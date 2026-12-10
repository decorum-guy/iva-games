# Iva Games на VPS — 26 ноября 2026

> Публичная копия очищена 1 декабря 2026 года: конкретные адреса, административный логин и выбранный SSH-порт заменены обозначениями. Их действующие значения берутся из закрытой конфигурации. Это не удаляет прежние версии из истории Git.

## Состояние выпуска

На `<VPS_IP>` установлен первый выпуск [`9f9be34f46840ce1afa93f5db7f39528a3e6c3f9`](https://github.com/decorum-guy/iva-games/commit/9f9be34f46840ce1afa93f5db7f39528a3e6c3f9). Он объединяет принятый кандидат `de63b90328ecd436fee79c12bd0fcb49358832b6` из [PR №9](https://github.com/decorum-guy/iva-games/pull/9) и процедуры размещения. Игровые файлы, правила и ресурсы совпадают с кандидатом. [CI ветки main](https://github.com/decorum-guy/iva-games/actions/runs/45816997101) выполнил 793 теста продукта, 5 тестов активации, сборку, HTTP smoke и 7 браузерных сценариев. [Выпуск образов](https://github.com/decorum-guy/iva-games/actions/runs/45817288842) проверил контейнеры, опубликовал их в GHCR и вернул `STAGED` с фактического VPS.

| Образ | Digest |
| --- | --- |
| chess | `sha256:407265131f98819741f3967e4c267519921efd78a71842bbc69439f38b90bf99` |
| platform | `sha256:a45af7b164ebdcf3af3d8e4c8f1f0ae9e7d593e18f93fdbe95d6532e5bf0caeb` |
| Caddy | `sha256:4851e54a46b206517c574821bb5cc67f170d2156041e9fbc4c9193b45e84a75b` |

Последнее состояние `WAITING_CONFIG`: отсутствует production SMTP, счётчик согласованных DNS-проверок равен 0. Cloudflare и Google возвращают старый `A <PREVIOUS_DNS_IP>` для корня и не находят A поддомена. На VPS работает приватный шахматный контейнер. Публичный Caddy и production platform ждут условия активации. Публичная браузерная приёмка, письма и проверка на физическом телефоне остаются открытыми.

## Доступ и сеть

- Mac: `ssh iva-games` → `<ADMIN_USER>@<VPS_IP>:<SSH_PORT>`. Успешны независимые подключения и sudo до и после переноса. Ключ загружен заново из Apple Keychain в изолированный агент. В эффективном sshd разрешён только publickey, вход без ключа получает `Permission denied (publickey)`, listener и правило UFW для TCP/22 удалены, прямой тест с Mac завершился тайм-аутом.
- Keychain, сервис `Iva Games VPS`, записи `Mac Ed25519 passphrase`, `<ADMIN_USER> sudo`, `root console recovery`. Apple OpenSSH также сохранил фразу для автоматической загрузки по пути `~/.ssh/id_ed25519_iva_games`. Пароль root изменён, новый проверен через PAM. VNC Eurobyte открывает отдельную консоль этого VPS. Откат сетевого доступа сохранён в `/root/iva-access-rollback/`; его временный таймер отменён после проверок.
- После контролируемой перезагрузки Mac повторно вошёл по ключу на `<SSH_PORT>`. Ubuntu 24.04.5 загрузила ядро `6.8.0-151-generic`. UFW, jail fail2ban, Docker и таймер включены и работают. Fail2ban использует journal. Тестовая блокировка адреса из документационного диапазона создала правило для `TCP/<SSH_PORT>` и затем снята.
- Прямой сетевой тест с Mac прошёл на 80/tcp, 443/tcp и 443/udp через короткую одноразовую службу. Публичный Caddy при этом не запускался. У приложений нет опубликованных портов; у VPS нет глобального IPv6.
- Фактический Docker bridge `<DOCKER_SUBNET_CIDR>`, динамический диапазон `<DOCKER_DYNAMIC_RANGE_CIDR>`. Приватный HTTP-тест Caddy подтвердил socket peer `<CADDY_PRIVATE_IP>`, перезапись подделанного `X-Iva-Client-IP` и доступ к Форсажу v2. Временный Caddy удалён; сертификаты не запрашивались.
- Изолированный запуск точного chess-образа на VPS прошёл 38 HTTP/WebSocket-проверок. Модели, шрифты и WAV совпали с принятыми файлами. Две независимые гостевые сессии сыграли ходы по правилам v2, приняли ничью, начали реванш и сохранили партию при перезапуске сервера.

## DNS и почта

В зоне `iva-games.pro` владелец меняет `A @` и создаёт `A chess`, обе на `<VPS_IP>`. На тех же именах не должно оставаться старых A, CNAME или AAAA. Глобальный IPv6 для данного VPS не настроен. DNS у регистратора не редактировался.

Настройки существующего SMTP для проекта не найдены. Нужны `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, разрешённый `SMTP_FROM` и, если провайдер требует авторизацию, `SMTP_USER` и `SMTP_PASSWORD`. Вводить их в root-owned файл по SSH через `ssh -t iva-games sudoedit /etc/iva-games/platform.env`. Формат `KEY=value`, без shell-кавычек. Значения SPF, DKIM и при необходимости записи верификации или Return-Path берутся из панели выбранного SMTP-провайдера. `TEST_EMAIL` опционален и нужен только для разрешённой проверки доставки. `TELEGRAM_ENABLED=false`.

```bash
ssh -t iva-games 'sudo cat /var/lib/iva-games/activation/state.json'
ssh -t iva-games 'sudo systemctl list-timers iva-games-activate.timer --no-pager'
ssh -t iva-games 'sudo journalctl -u iva-games-activate.service -n 30 --no-pager'
```

`iva-games-activate.service` и таймер установлены в systemd. После перезагрузки журнал подтвердил повторные запуски примерно раз в минуту. Таймер сверяет два последовательных результата от двух резолверов, затем проверяет SMTP по TLS без отправки письма, Compose и внутренний health. Caddy стартует после этих проверок. После `WAITING_TLS` проверяются три HTTPS health-ответа с системным доверием к сертификату. Состояние `ACTIVE` отключает таймер первого запуска. Тесты с подменой DNS покрывают старый или смешанный адрес, один готовый домен, ошибку резолвера, неверную AAAA и сброс последовательности. Проверка повторных проходов `WAITING_TLS` и `ACTIVE` выполнена тестами с подменой зависимостей.

## Копии и обновления

Снимок `/srv/iva-games-backups/preflight-20261126T121520Z` содержит две отдельные пары SQLite. У шахмат снята копия рабочего приватного volume. У портала проверен отдельный volume с тем же образом, анонимной сессией и отключённой сетью, поскольку production SMTP ещё отсутствует. Обе пары восстановлены в новые `iva-games-restore-chess-initial` и `iva-games-restore-platform-initial`. Запущены изолированные приложения, проверены health, SQLite integrity и внешние ключи. Сессия портала пережила восстановление, аккаунтов в этой копии нет. На Mac экспортирован архив в `~/Library/Application Support/Iva Games VPS/backups` под FileVault с правами 0600, сверены 13 SHA-256.

Для повторной проверки из резервной копии на VPS выбрать новое уникальное имя volume. Образы по digest должны присутствовать локально.

```bash
sudo /opt/iva-games/deploy/restore-check.sh \
  /srv/iva-games-backups/preflight-20261126T121520Z/chess iva-games-restore-chess-recheck
sudo /opt/iva-games/deploy/restore-check.sh \
  /srv/iva-games-backups/preflight-20261126T121520Z/platform-isolated iva-games-restore-platform-recheck
```

GitHub environment `production` ограничен `main`. После успешного CI workflow заново проверяет и публикует фактические образы с SHA. На VPS ключ CI вызывает только фиксированную процедуру `iva-deploy`; личный ключ Mac остаётся на Mac. При первом выпуске процедура загрузила ровно закреплённые digest и сохранила их в `/etc/iva-games/pins.json`. До `ACTIVE` другие SHA откладываются. После `ACTIVE` изменившиеся сервисы обновляются под тем же lock, с резервной копией перед обновлением и проверкой HTTPS. При совместимости допускается откат образа с сохранением текущих томов. При сбое не подменять их старой копией. Оператор проверяет `/var/lib/iva-games/activation/pending.json`, `deploy-error.json` и состояние сервисов перед ручным продолжением.

Штатная публикация образов и ответ `STAGED` подтверждают реестр образов, ключ CI, политику допуска релиза и транспорт до VPS. В отдельной проверке CI-ключ получил отказ в TCP forwarding и в запуске произвольной команды. Другой SHA до `ACTIVE` получил `DEFERRED`. Контролируемое обновление работающего сайта и браузерные проверки обеих игр, аккаунтов и сетевых сценариев остаются после первого HTTPS.
