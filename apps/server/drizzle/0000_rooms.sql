CREATE TABLE rooms (
 code text PRIMARY KEY,
 version integer NOT NULL,
 state jsonb NOT NULL,
 CONSTRAINT room_identity CHECK (state->>'code'=code AND (state->>'version')::integer=version)
);
