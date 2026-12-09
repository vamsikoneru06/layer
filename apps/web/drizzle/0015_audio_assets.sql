ALTER TABLE "assets" DROP CONSTRAINT "assets_kind_check";--> statement-breakpoint
ALTER TABLE "assets" DROP CONSTRAINT "assets_mime_check";--> statement-breakpoint
ALTER TABLE "assets" DROP CONSTRAINT "assets_video_check";--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_audio_check" CHECK (("assets"."kind" = 'audio') = ("assets"."mime" in ('audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg')) and ("assets"."name" is null or ("assets"."kind" = 'audio' and char_length("assets"."name") <= 120)));--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_kind_check" CHECK ("assets"."kind" in ('photo', 'thumbnail', 'sticker', 'video', 'audio'));--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_mime_check" CHECK ("assets"."mime" in ('image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg'));--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_video_check" CHECK (("assets"."kind" = 'video') = ("assets"."mime" in ('video/mp4', 'video/webm')) and ("assets"."duration_ms" is null or "assets"."kind" in ('video', 'audio')));