ALTER TABLE "assets" DROP CONSTRAINT "assets_kind_check";--> statement-breakpoint
ALTER TABLE "assets" DROP CONSTRAINT "assets_mime_check";--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "duration_ms" integer;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_video_check" CHECK (("assets"."kind" = 'video') = ("assets"."mime" in ('video/mp4', 'video/webm')) and ("assets"."duration_ms" is null or "assets"."kind" = 'video'));--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_kind_check" CHECK ("assets"."kind" in ('photo', 'thumbnail', 'sticker', 'video'));--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_mime_check" CHECK ("assets"."mime" in ('image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'video/mp4', 'video/webm'));