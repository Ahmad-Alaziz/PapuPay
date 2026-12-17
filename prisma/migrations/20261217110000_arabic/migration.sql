ALTER TYPE "Locale" ADD VALUE 'ar';
ALTER TYPE "MenuLanguage" ADD VALUE 'ar';
ALTER TABLE "venue_settings" ADD COLUMN "menu_pdf_ar_asset_id" UUID;
