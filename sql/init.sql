CREATE TABLE IF NOT EXISTS public.tasks (
    id UUID PRIMARY KEY,
    owner_login TEXT NOT NULL,
    title VARCHAR(200) NOT NULL,
    done BOOLEAN NOT NULL DEFAULT FALSE,
    run_id VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS tasks_owner_run_idx ON public.tasks (owner_login, run_id);
