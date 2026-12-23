import "@typespec/http";
import "@typespec/json-schema";
import "@typespec/openapi";

using TypeSpec.Http;
using TypeSpec.JsonSchema;
using TypeSpec.OpenAPI;

@service(#{ title: "Календарь звонков" })
namespace CallCalendar;

model Health {
  status: "ok";
}

@get
@route("/api/health")
@operationId("getHealth")
op getHealth(): Health;

@format("uuid")
@pattern("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$")
scalar UuidV4 extends string;

scalar MeetingTypeId extends UuidV4;

@minValue(5)
@maxValue(120)
@multipleOf(5)
scalar MeetingDuration extends integer;

model CreateMeetingTypeRequest {
  ...Record<never>;

  @doc("От 1 до 100 символов после обрезки пробельных символов по краям.")
  @pattern("^\\s*\\S(?:[\\s\\S]{0,98}\\S)?\\s*$")
  name: string;
  durationMinutes: MeetingDuration;
  @maxLength(500)
  description?: string;
}

model MeetingType {
  id: MeetingTypeId;
  @minLength(1)
  @maxLength(100)
  name: string;
  durationMinutes: MeetingDuration;
  @maxLength(500)
  description?: string;
}

enum ErrorCode {
  INVALID_REQUEST,
  UNSUPPORTED_MEDIA_TYPE,
  MEETING_TYPE_NAME_TAKEN,
  MEETING_TYPE_NOT_FOUND,
  ATTEMPT_MISMATCH,
  SLOT_UNAVAILABLE,
  SLOT_TAKEN,
  INTERNAL_ERROR,
}

model FieldError {
  field: string;
  message: string;
}

model ApiError {
  code: ErrorCode;
  message: string;
  fieldErrors?: FieldError[];
}

model ErrorWithCode<Code extends ErrorCode> extends ApiError {
  code: Code;
}

model NameFieldError extends FieldError {
  field: "name";
}

model MeetingTypeNameTakenError extends ErrorWithCode<ErrorCode.MEETING_TYPE_NAME_TAKEN> {
  @minItems(1)
  fieldErrors: NameFieldError[];
}

model ApiErrorResponse<Status extends integer, ErrorBody extends ApiError> {
  @statusCode status: Status;
  @body body: ErrorBody;
}

@post
@route("/api/meeting-types")
@operationId("createMeetingType")
op createMeetingType(@body body: CreateMeetingTypeRequest):
  { @statusCode status: 201; @body body: MeetingType; }
  | ApiErrorResponse<400, ErrorWithCode<ErrorCode.INVALID_REQUEST>>
  | ApiErrorResponse<409, MeetingTypeNameTakenError>
  | ApiErrorResponse<415, ErrorWithCode<ErrorCode.UNSUPPORTED_MEDIA_TYPE>>
  | ApiErrorResponse<500, ErrorWithCode<ErrorCode.INTERNAL_ERROR>>;

@get
@route("/api/meeting-types")
@operationId("listMeetingTypes")
op listMeetingTypes():
  {
    @statusCode status: 200;
    @header("Cache-Control") cacheControl: "no-store";
    @body body: MeetingType[];
  }
  | ApiErrorResponse<500, ErrorWithCode<ErrorCode.INTERNAL_ERROR>>;

scalar CalendarDate extends plainDate;

@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$")
@format("date-time")
scalar UtcInstant extends string;

model Slot {
  startAt: UtcInstant;
  endAt: UtcInstant;
}

model AvailabilityDay {
  date: CalendarDate;
  isWorkingDay: boolean;
  @doc("Свободные слоты в порядке возрастания времени начала.")
  slots: Slot[];
}

model Availability {
  timeZone: "Europe/Moscow";
  @minItems(14)
  @maxItems(14)
  @doc("Даты по Москве в порядке возрастания, начиная с текущей даты.")
  days: AvailabilityDay[];
}

@get
@route("/api/meeting-types/{meetingTypeId}/availability")
@operationId("getAvailability")
op getAvailability(@path meetingTypeId: MeetingTypeId):
  {
    @statusCode status: 200;
    @header("Cache-Control") cacheControl: "no-store";
    @body body: Availability;
  }
  | ApiErrorResponse<400, ErrorWithCode<ErrorCode.INVALID_REQUEST>>
  | ApiErrorResponse<404, ErrorWithCode<ErrorCode.MEETING_TYPE_NOT_FOUND>>
  | ApiErrorResponse<500, ErrorWithCode<ErrorCode.INTERNAL_ERROR>>;

scalar AttemptId extends UuidV4;

@pattern("^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])[Tt]([01][0-9]|2[0-3]):[0-5][0-9]:([0-5][0-9]|60)(\\.[0-9]{1,3})?([Zz]|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$")
@format("date-time")
scalar BookingInstant extends string;

model CreateMeetingRequest {
  ...Record<never>;
  meetingTypeId: MeetingTypeId;
  startAt: BookingInstant;
  attemptId: AttemptId;
  @doc("Необязательная заметка к встрече. Пробельные символы по краям удаляются; пустая заметка считается отсутствующей.")
  @maxLength(500)
  note?: string;
}

model BookingConfirmation {
  meetingTypeId: MeetingTypeId;
  meetingTypeName: string;
  startAt: UtcInstant;
  endAt: UtcInstant;
}

@post
@route("/api/meetings")
@operationId("createMeeting")
op createMeeting(@body body: CreateMeetingRequest):
  { @statusCode status: 201; @body body: BookingConfirmation; }
  | ApiErrorResponse<400, ErrorWithCode<ErrorCode.INVALID_REQUEST>>
  | ApiErrorResponse<404, ErrorWithCode<ErrorCode.MEETING_TYPE_NOT_FOUND>>
  | ApiErrorResponse<409, ErrorWithCode<ErrorCode.ATTEMPT_MISMATCH | ErrorCode.SLOT_TAKEN>>
  | ApiErrorResponse<415, ErrorWithCode<ErrorCode.UNSUPPORTED_MEDIA_TYPE>>
  | ApiErrorResponse<422, ErrorWithCode<ErrorCode.SLOT_UNAVAILABLE>>
  | ApiErrorResponse<500, ErrorWithCode<ErrorCode.INTERNAL_ERROR>>;

model UpcomingMeeting {
  meetingTypeName: string;
  startAt: UtcInstant;
  endAt: UtcInstant;
  @maxLength(500)
  note?: string;
}

@get
@route("/api/meetings/upcoming")
@operationId("listUpcomingMeetings")
@doc("Встречи всех типов, начало которых строго позже текущего времени, по возрастанию времени начала.")
op listUpcomingMeetings():
  {
    @statusCode status: 200;
    @header("Cache-Control") cacheControl: "no-store";
    @body body: UpcomingMeeting[];
  }
  | ApiErrorResponse<500, ErrorWithCode<ErrorCode.INTERNAL_ERROR>>;
