/** Player-facing messages; unknown errors keep the generic safe fallback. */
export const platformErrorCopy: Record<string, [string, string]> = {
  INVALID_DISCARD_THRESHOLD: ["Порог сброса должен быть от 1 до 29 карт.", "The discard threshold must be between 1 and 29 cards."],
  ROOM_CLOSED: ["Комната закрыта.", "Room closed."],
  GUEST_LINK_INVALID: ["Ссылка больше не действует. Попросите хозяина прислать новую.", "This link has expired. Ask the host for a new one."],
  GUEST_ROOM_ONLY: ["Сначала выйдите из гостевого режима.", "Sign out as a guest to continue."],
  TELEGRAM_RETURN_EXPIRED: ["Ссылка истекла или уже использована. Запросите новую через /start в боте.", "This link expired or was already used. Send /start to the bot for another one."],
  HUMANS_REQUIRED: ["Пригласите второго игрока или откройте практику «Сдвига».", "Invite a second player or open Shift practice."],
  INVALID_TEAMS: ["Проверьте команды: игроков должно быть поровну.", "Check the teams: they need equal numbers of players."],
  INVALID_ROLES: ["Выберите одного штурмана в каждой команде.", "Choose one navigator for each team."],
  NETWORK: [
    "Не получилось. Попробуйте ещё раз.",
    "Something went wrong. Please try again.",
  ],
  INVALID_CREDENTIALS: [
    "Почта или пароль не подходят.",
    "The email or password is incorrect.",
  ],
  INVALID_AVATAR_PHOTO: ["Не удалось сохранить фото. Выберите другое изображение.", "Could not save the photo. Choose another image."],
  EMAIL_NOT_VERIFIED: [
    "Сначала подтвердите почту — ссылка в письме.",
    "Please confirm your email using the link in your inbox.",
  ],
  EMAIL_UNVERIFIED: [
    "Сначала подтвердите почту — ссылка в письме.",
    "Please confirm your email using the link in your inbox.",
  ],
  EMAIL_TAKEN: [
    "Для этой почты уже есть аккаунт. Войдите или восстановите пароль.",
    "An account already uses this email. Sign in or recover your password.",
  ],
  HANDLE_TAKEN: [
    "Это имя пользователя уже занято. Выберите другое.",
    "This username is taken. Choose another one.",
  ],
  RATE_LIMITED: [
    "Слишком много попыток. Немного подождите и повторите.",
    "Too many attempts. Wait a little and retry.",
  ],
  ROOM_FULL: ["В комнате нет мест.", "The room is full."],
  STALE_REVISION: [
    "Игра обновилась. Выберите ещё раз.",
    "The game changed. Choose again.",
  ],
  REVISION_CONFLICT: [
    "Игра обновилась. Выберите ещё раз.",
    "The game changed. Choose again.",
  ],
  NOT_READY: [
    "Для старта все участники должны подтвердить готовность.",
    "Everyone must be ready before the game starts.",
  ],
  INVITATION_EXPIRED: [
    "Приглашение истекло. Попросите отправить новое.",
    "This invitation expired. Ask for a new one.",
  ],
  INVITE_EXPIRED: [
    "Приглашение истекло. Попросите отправить новое.",
    "This invitation expired. Ask for a new one.",
  ],
  TOKEN_INVALID: [
    "Ссылка недействительна или уже использована. Запросите новое письмо.",
    "This link is invalid or has been used. Request a new email.",
  ],
  INVALID_TOKEN: [
    "Ссылка недействительна или уже использована. Запросите новое письмо.",
    "This link is invalid or has been used. Request a new email.",
  ],
  TOKEN_EXPIRED: [
    "Срок ссылки истёк. Запросите новое письмо.",
    "This link expired. Request a new email.",
  ],
  FORBIDDEN: [
    "У вашего аккаунта нет доступа к этому действию.",
    "Your account cannot perform this action.",
  ],
  NOT_FOUND: [
    "Это приглашение или комната больше недоступны.",
    "This invitation or room is no longer available.",
  ],
  NOT_FRIENDS: [
    "Приглашать можно только принятых друзей.",
    "You can only invite accepted friends.",
  ],
  GAME_UNAVAILABLE: ["Игра скоро появится здесь.", "This game is coming soon."],
  GAME_TIMEOUT: [
    "Не получилось. Попробуйте ещё раз.",
    "Something went wrong. Please try again.",
  ],
  GAME_VERSION_UNAVAILABLE: [
    "Игра обновилась. Создайте новую комнату.",
    "The game was updated. Create a new room.",
  ],
  BLOCKED: [
    "Действие недоступно из-за блокировки.",
    "A block prevents this action.",
  ],
  SESSION_REQUIRED: [
    "Обновите страницу и войдите снова.",
    "Refresh the page and sign in again.",
  ],
  UNAUTHENTICATED: [
    "Войдите снова, чтобы продолжить.",
    "Sign in again to continue.",
  ],
  CSRF_INVALID: [
    "Обновите страницу и попробуйте ещё раз.",
    "Reload the page and try again.",
  ],
  INVALID_EMAIL: [
    "Проверьте адрес электронной почты.",
    "Check the email address.",
  ],
  INVALID_PASSWORD: [
    "Пароль должен содержать от 15 до 128 символов.",
    "The password must contain 15–128 characters.",
  ],
  INVALID_HANDLE: [
    "Имя пользователя: 3–24 латинские буквы, цифры или _.",
    "Use 3–24 letters, numbers or _ for your username.",
  ],
  SIGNUP_UNAVAILABLE: [
    "Этот адрес или имя пользователя уже заняты. Выберите другое имя или войдите.",
    "This email or username is taken. Choose another name or sign in.",
  ],
  TELEGRAM_AUTH_PENDING: ["Откройте бота и нажмите «Старт».", "Open the bot and press Start."],
  TELEGRAM_AUTH_INVALID: ["Проверьте код.", "Check the code."],
  TELEGRAM_AUTH_EXPIRED: ["Запросите новый код.", "Request another code."],
  AUTH_ALREADY_SIGNED_IN: ["Вы уже вошли.", "You are already signed in."],
  AUTH_BUSY: [
    "Не получилось войти. Попробуйте ещё раз.",
    "Could not sign in. Try again.",
  ],
  MAIL_UNAVAILABLE: [
    "Не удалось отправить письмо. Попробуйте ещё раз.",
    "Could not send the email. Try again.",
  ],
  ACTION_UNAVAILABLE: [
    "Это действие сейчас недоступно.",
    "This action is currently unavailable.",
  ],
  REQUEST_COOLDOWN: [
    "Повторную заявку можно отправить через сутки.",
    "You can send another request after 24 hours.",
  ],
  REQUEST_CLOSED: [
    "Эта заявка уже обработана.",
    "This request has already been handled.",
  ],
  ROOM_NOT_OPEN: [
    "Комнату уже нельзя изменить.",
    "This room can no longer be changed.",
  ],
  ROOM_LIMIT: [
    "Сначала закройте одну из ваших активных комнат.",
    "Close one of your active rooms first.",
  ],
  MATCH_ALREADY_STARTED: [
    "Партия уже началась.",
    "The game has already started.",
  ],
  BOTS_UNSUPPORTED: [
    "В этой игре пока нет ботов.",
    "This game has no bots yet.",
  ],
  FRIENDS_REQUIRED: [
    "Приглашать можно только принятых друзей.",
    "You can only invite accepted friends.",
  ],
  ALREADY_JOINED: [
    "Друг уже находится в этой комнате.",
    "Your friend is already in this room.",
  ],
  INVITATION_CLOSED: [
    "Это приглашение больше не действует. Попросите новое.",
    "This invitation is no longer valid. Ask for a new one.",
  ],
  RESERVATION_REQUIRED: [
    "Примите новое приглашение.",
    "Accept a new invitation.",
  ],
  PLAYER_COUNT: [
    "Для старта нужно больше участников.",
    "More players are needed to start.",
  ],
  PLAYERS_NOT_READY: [
    "Все участники должны подтвердить готовность.",
    "Everyone must confirm readiness.",
  ],
  RESERVATIONS_PENDING: [
    "Ждём приглашённых друзей.",
    "Waiting for invited friends.",
  ],
  MATCH_NOT_STARTED: [
    "Партия ещё не началась.",
    "The game has not started yet.",
  ],
  ALREADY_SUBMITTED: [
    "Вы уже выбрали число.",
    "You have already picked a number.",
  ],
  MATCH_FINISHED: ["Партия уже завершена.", "The game has finished."],
  STALE_PHASE: ["Этап уже сменился. Выберите действие снова.", "The phase has changed. Choose another action."],
  INSUFFICIENT_RESOURCES: ["Не хватает свободных ресурсов.", "Not enough available resources."],
  ASSET_UNAVAILABLE: ["Это имущество уже обещано в другом предложении.", "This property is held for another offer."],
  EMPTY_LOT_LIMIT: ["Можно владеть только одним пустым участком.", "You can own only one empty lot."],
  INVALID_BID: ["Проверьте участок и сумму ставки.", "Check the lot and bid amount."],
  INVALID_TRADE: ["Обе стороны должны что-то отдать. Проверьте условия.", "Both sides must give something. Check the terms."],
  INVALID_PARK: ["На парк нужно ровно 4 монеты, 1 материал и 1 бригада.", "A park needs exactly 4 coins, 1 material and 1 crew."],
  OFFER_CHANGED: ["Предложение уже изменилось или закрылось.", "This offer has changed or closed."],
  OFFER_LIMIT: ["У вас уже три открытых предложения. Закройте одно.", "You already have three open offers. Close one first."],
  PARK_UNAVAILABLE: ["На этом месте парк уже построен.", "A park has already been built here."],
  NOT_YOUR_TURN: ["Сейчас ход другого игрока.", "It is another player's turn."],
  WRONG_PHASE: ["Сейчас это действие недоступно.", "This action is not available in this phase."],
  INVALID_LOT: ["Выберите подходящий участок.", "Choose a suitable lot."],
  PLAYER_LEFT: ["Этот игрок вышел из партии.", "This player has left the game."],
  INVALID_MAP: ["Выберите другую карту.", "Choose another map."],
  INVALID_SETTINGS: ["Проверьте настройки комнаты.", "Check the room settings."],
  INVALID_INPUT: ["Проверьте заполненные поля.", "Check the form fields."],
  INTERNAL_ERROR: [
    "Не получилось. Попробуйте ещё раз.",
    "Something went wrong. Please try again.",
  ],
  SERVER_RESTARTING: ["Обновляем игру. Подождите немного и подключитесь снова.", "The game is updating. Wait a moment and reconnect."],
  LIVE_BUSY: ["Сейчас много игроков. Подождите немного и подключитесь снова.", "The server is busy. Wait a moment and reconnect."],
  LIVE_SCOPE_MISMATCH: ["Откройте текущую партию из списка комнат.", "Open the current game from your rooms."],
  LIVE_SUPERSEDED: ["Игра открыта в другой вкладке. Продолжите там или подключитесь снова.", "The game is open in another tab. Continue there or reconnect."],
  LIVE_UNAVAILABLE: ["Не удалось подключиться к игре. Попробуйте ещё раз.", "Could not connect to the game. Please try again."],
  MATCH_NOT_FINISHED: ["Дождитесь завершения партии.", "Wait for the game to finish."],
  REAUTH_REQUIRED: ["Войдите снова, чтобы подтвердить это действие.", "Sign in again to confirm this action."],
  LINK_EXPIRED: ["Ссылка подключения устарела. Начните подключение заново.", "This connection link has expired. Start again."],
  LINK_ALREADY_USED: ["Эта ссылка уже использована. Проверьте подключение или запросите новую.", "This link has already been used. Check the connection or request a new one."],
  LINK_PROOF_LOCKED: ["Начните подключение Telegram заново.", "Start connecting Telegram again."],
  LINK_PROOF_INVALID: ["Проверьте код подтверждения.", "Check the confirmation code."],
  LINK_SESSION_MISMATCH: ["Начните подключение Telegram в этом браузере.", "Start connecting Telegram in this browser."],
  TELEGRAM_ALREADY_LINKED: ["Этот Telegram уже подключён к другому аккаунту.", "This Telegram account is already connected to another account."],
  TELEGRAM_NOT_CONFIGURED: ["Подключение Telegram пока недоступно.", "Telegram connection is not available yet."],
  TELEGRAM_NOT_LINKED: ["Сначала подключите Telegram.", "Connect Telegram first."],
  TELEGRAM_UNREACHABLE: ["Подключите Telegram заново.", "Reconnect Telegram."],
  BODY_TOO_LARGE: ["Файл слишком большой. Выберите файл поменьше.", "This file is too large. Choose a smaller one."],
  IDEMPOTENCY_CONFLICT: ["Запрос уже изменился. Обновите страницу перед повтором.", "The request has changed. Refresh the page before trying again."],
  INVALID_IDEMPOTENCY_KEY: ["Обновите страницу и повторите действие.", "Refresh the page and try again."],
  INVALID_JSON: ["Не удалось отправить данные. Обновите страницу и повторите действие.", "Could not send the data. Refresh the page and try again."],
  JSON_REQUIRED: ["Обновите страницу и повторите действие.", "Refresh the page and try again."],
  INVALID_URL: ["Проверьте адрес страницы или вернитесь к выбору игр.", "Check the page address or return to the games."],
  METHOD_NOT_ALLOWED: ["Обновите страницу и повторите действие.", "Refresh the page and try again."],
  HOST_NOT_ALLOWED: ["Откройте игру на iva-games.pro.", "Open the game at iva-games.pro."],
  ORIGIN_NOT_ALLOWED: ["Откройте игру на iva-games.pro и повторите действие.", "Open the game at iva-games.pro and try again."],
};
