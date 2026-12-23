# README.vps.md

## Конфигурация VPS
```
- FirstByte — KVM-SSD-4-AMS VL
- Дата-центр: Амстердам, Нидерланды
- ОС: Debian 12 amd64
- CPU: 6 vCPU
- RAM: 6 GB
- Swap: 3 GB
- SSD: 100 GB
- IP: 83.147.233.237
- Рабочий пользователь: belko
- Панель управления: без лицензии.
- Стоимость: 1'759 ₽/мес.
```
## 1. Общие настройки (под root)

```bash
# Обновляем информацию о пакетах и устанавливаем Vim и Git
apt update
apt install -y vim git ca-certificates

# Создаём рабочего пользователя
adduser belko
usermod -aG sudo belko

# Настраиваем беспарольный sudo
echo 'belko ALL=(ALL:ALL) NOPASSWD: ALL' > /etc/sudoers.d/belko
chmod 440 /etc/sudoers.d/belko
visudo -c

# Генерируем русскую локаль
sed -i 's/^# ru_RU.UTF-8 UTF-8/ru_RU.UTF-8 UTF-8/' /etc/locale.gen
locale-gen

# Проверяем
id belko
locale -a
```


## 2. Настройка SSH-доступа

На домашнем ПК в Cygwin:

```bash
# Добавляем существующий публичный ключ домашнего ПК на VPS
# При необходимости указываем фактическое имя файла ключа
cat ~/.ssh/id_ed25519.pub | ssh belko@83.147.233.237 \
    'umask 077; mkdir -p ~/.ssh; cat >> ~/.ssh/authorized_keys'

# Проверяем авторизацию по ключу
ssh -o PreferredAuthentications=publickey belko@83.147.233.237

# Проверяем sudo
sudo -n whoami
```

На VPS под root:

```bash
# Запрещаем прямой вход root и парольную авторизацию SSH
cat > /etc/ssh/sshd_config.d/00-hardening.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AllowTcpForwarding yes
EOF

# Проверяем конфигурацию
sshd -t
sshd -T | grep -E '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication|allowtcpforwarding) '

# Применяем конфигурацию после успешной проверки
systemctl reload ssh
```

На домашнем ПК в новом окне Cygwin:

```bash
# Проверяем запрет входа под root
ssh root@83.147.233.237

# Проверяем вход под рабочим пользователем
ssh belko@83.147.233.237
```

Старую root-сессию закрываем только после успешной проверки.


## 3. Настройка окружения пользователя (под belko)

```bash
# Настраиваем локаль
echo 'export LANG=ru_RU.UTF-8' >> ~/.bashrc
echo 'export LC_ALL=ru_RU.UTF-8' >> ~/.bashrc
source ~/.bashrc

# Проверяем
locale
sudo -n whoami
```


## 4. Настройка Git и GitHub (под belko)

```bash
# Настраиваем Git
git config --global user.name "belko-gh"
git config --global user.email "belko@mail.ru"

# Генерируем SSH-ключ для GitHub
ssh-keygen -t ed25519 -C "belko-gh-vps-ams" -f ~/.ssh/id_ed25519

# Выводим публичный ключ
cat ~/.ssh/id_ed25519.pub
```

Добавляем публичный ключ в GitHub:

https://github.com/settings/ssh/new

- Title: FirstByte VPS Amsterdam
- Key type: Authentication Key
- Key: содержимое ~/.ssh/id_ed25519.pub

```bash
# Проверяем авторизацию в GitHub
ssh -T git@github.com

# Создаём рабочий каталог и клонируем репозиторий
mkdir -p ~/ws
cd ~/ws
git clone git@github.com:belko-gh/ai-for-developers-project-386.git

# Проверяем репозиторий
cd ~/ws/ai-for-developers-project-386
git remote -v
git status
```


## 5. Установка mise (под belko)

https://mise.jdx.dev/

```bash
# Устанавливаем mise
curl -fsSL https://mise.run | sh

# Активируем mise в Bash
echo 'eval "$(~/.local/bin/mise activate bash)"' >> ~/.bashrc
source ~/.bashrc

# Проверяем
mise --version
```


## 6. Установка OpenCode (под belko)

https://opencode.ai/docs/

```bash
# Устанавливаем OpenCode
curl -fsSL https://opencode.ai/v2/install | bash
```

Переподключаемся по SSH.

```bash
# Проверяем и запускаем OpenCode
opencode --version
opencode
```

В интерфейсе OpenCode:

1. Вводим /connect
2. Выбираем OpenAI.
3. Выбираем Codex device code (legacy).
4. Открываем https://auth.openai.com/codex/device
5. Вводим код и авторизуемся через аккаунт ChatGPT Plus.
6. Вводим /models.
7. Выбираем GPT-6.2 Sol, reasoning medium.
8. Проверяем ответ модели.


## 7. Установка Docker Engine (под belko)

https://docs.docker.com/engine/install/debian/

```bash
# Добавляем официальный GPG-ключ Docker
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

# Добавляем официальный репозиторий Docker
sudo tee /etc/apt/sources.list.d/docker.sources <<'EOF'
Types: deb
URIs: https://download.docker.com/linux/debian
Suites: bookworm
Components: stable
Architectures: amd64
Signed-By: /etc/apt/keyrings/docker.asc
EOF

# Устанавливаем Docker Engine и Docker Compose
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Разрешаем запуск Docker без sudo
sudo usermod -aG docker belko
```

Переподключаемся по SSH.

```bash
# Проверяем членство в группе docker и работу Docker
id
docker --version
docker compose version
docker run --rm hello-world
```


## 8. Установка инструментов разработки (под belko)

```bash
# Устанавливаем Node.js 24 LTS, npm, hk и Pitchfork
mise use -g node@24 hk pitchfork

# Проверяем установленные инструменты
node --version
npm --version
hk --version
pitchfork --version
mise ls
```

Конфигурация Git-хуков, mise daemons и зависимости npm
будут добавлены непосредственно при разработке проекта.


## 9. Проверка готовности окружения (под belko)

```bash
# Проверяем установленные инструменты
git --version
mise --version
node --version
npm --version
hk --version
pitchfork --version
opencode --version
docker --version
docker compose version

# Проверяем репозиторий
cd ~/ws/ai-for-developers-project-386
git status
git remote -v

# Проверяем состояние системных служб
systemctl --failed
systemctl is-active ssh
systemctl is-active docker
```


## 10. Проверка HTTP через SSH-туннель

На VPS под belko:

```bash
# Запускаем временный HTTP-сервер
node -e 'require("http").createServer((req,res)=>res.end("VPS OK")).listen(3000,"127.0.0.1")'
```

На домашнем ПК в отдельном окне Cygwin:

```bash
# Создаём SSH-туннель
ssh -N -L 127.0.0.1:3000:127.0.0.1:3000 belko@83.147.233.237
```

Открываем в браузере домашнего ПК:

http://localhost:3000

Ожидаемый результат: VPS OK.

Останавливаем HTTP-сервер и SSH-туннель через Ctrl+C.