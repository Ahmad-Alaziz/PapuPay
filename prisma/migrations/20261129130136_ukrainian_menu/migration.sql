-- AlterEnum
ALTER TYPE "MenuLanguage" ADD VALUE 'uk';

-- AlterTable
ALTER TABLE "venue_settings" ADD COLUMN     "menu_pdf_uk_asset_id" UUID;
