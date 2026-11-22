-- A laptop signed in as this account can ask the phone on the same account to open the camera.
CREATE TABLE "camera_handoffs" (
    "user_id" UUID NOT NULL,
    "source_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "camera_handoffs_pkey" PRIMARY KEY ("user_id")
);

ALTER TABLE "camera_handoffs" ADD CONSTRAINT "camera_handoffs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
