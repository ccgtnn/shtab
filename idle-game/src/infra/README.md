# infra

Адаптеры IO, времени и хранения. Импортирует только core через index.ts, не meta или web.
client: отдельный Supabase-клиент с общей сессией origin; RPC привязаны к проверенному владельцу токеном.
rpc: Zod-сводка и version/claims, декодер SaveState передаётся из app; ошибки VersionConflict/ClaimRejected/Offline.
cache: cs_prod_<userId>, валидный предыдущий снимок backup_prev, очередь и неизменяемая попытка с payload/key/eventAt.
Битый JSON не заменяет backup; восстановление только подтверждённого снимка, без неопределённой очереди.
FUTURE_SCHEMA блокирует перезапись. Date.now только systemClock.
Координатор app/sync.ts связывает infra и meta: replay, rebase, один повтор, изоляция отклонённой команды.
