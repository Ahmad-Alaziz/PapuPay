-- Import the legacy public catalogue once. Asset references work exactly like
-- merchant uploads and belong to this venue. Detaching a file stays permanent.
BEGIN;
ALTER TABLE venue_settings ADD COLUMN colors JSONB NOT NULL DEFAULT '{}',
    ADD COLUMN wallet_location JSONB;

DO $import$
DECLARE
    merchant UUID;
    saved venue_settings%ROWTYPE;
BEGIN
    SELECT id INTO merchant FROM venues WHERE slug='sweeto';
    IF merchant IS NULL THEN RETURN; END IF;
    INSERT INTO venue_settings (venue_id, updated_at) VALUES (merchant, now())
        ON CONFLICT (venue_id) DO NOTHING;
    SELECT * INTO saved FROM venue_settings WHERE venue_id=merchant FOR UPDATE;
    UPDATE venue_settings SET
        address=coalesce(address, 'Puławska 246 / 8, Warszawa'),
        map_url=coalesce(map_url, 'https://www.google.com/maps?cid=12629433022150019195'),
        review_url=coalesce(review_url, 'https://search.google.com/local/writereview?placeid=ChIJZSkE8-IzGUcRewjXh2vCRK8'),
        wallet_location=CASE WHEN (address IS NULL OR address='Puławska 246 / 8, Warszawa')
            AND (map_url IS NULL OR map_url='https://www.google.com/maps?cid=12629433022150019195')
            THEN '{"latitude":52.1720425,"longitude":21.0185431}'::jsonb END,
        updated_at=now()
    WHERE venue_id=merchant;

    IF saved.logo_asset_id IS NULL THEN
        INSERT INTO assets (id,venue_id,kind,storage_path,content_type,byte_size,language)
        VALUES ('acf4cc10-865a-42b7-8a02-ee7dd9a9237b',merchant,'LOGO','/assets/sweeto/logo-blue.png','image/png',6541,NULL);
        UPDATE venue_settings SET logo_asset_id='acf4cc10-865a-42b7-8a02-ee7dd9a9237b' WHERE venue_id=merchant;
    END IF;
    IF saved.logo_white_asset_id IS NULL AND saved.logo_asset_id IS NULL THEN
        INSERT INTO assets (id,venue_id,kind,storage_path,content_type,byte_size,language)
        VALUES ('83e010c4-a07c-4df8-9a85-d2dd3f0be820',merchant,'LOGO_WHITE','/assets/sweeto/logo-white.png','image/png',6602,NULL);
        UPDATE venue_settings SET logo_white_asset_id='83e010c4-a07c-4df8-9a85-d2dd3f0be820' WHERE venue_id=merchant;
    END IF;
    IF saved.banner_asset_id IS NULL THEN
        INSERT INTO assets (id,venue_id,kind,storage_path,content_type,byte_size,language)
        VALUES ('7f268943-b080-4ce4-a586-f79b557b924d',merchant,'BANNER','/assets/sweeto/sweeto-crunch.jpg','image/jpeg',189596,NULL);
        UPDATE venue_settings SET banner_asset_id='7f268943-b080-4ce4-a586-f79b557b924d' WHERE venue_id=merchant;
    END IF;
    IF saved.menu_pdf_pl_asset_id IS NULL THEN
        INSERT INTO assets (id,venue_id,kind,storage_path,content_type,byte_size,language)
        VALUES ('11f2026e-0c44-4df5-978f-0513e5a2e7b0',merchant,'MENU_PDF','/assets/sweeto/menu.pdf','application/pdf',385911,'pl');
        UPDATE venue_settings SET menu_pdf_pl_asset_id='11f2026e-0c44-4df5-978f-0513e5a2e7b0' WHERE venue_id=merchant;
    END IF;
    IF saved.menu_items='[]'::jsonb THEN
        INSERT INTO assets (id,venue_id,kind,storage_path,content_type,byte_size,language)
        VALUES ('5dd1af6e-56e9-46b0-a6ce-431f9f3bef1a',merchant,'MENU_IMAGE','/assets/sweeto/matylda.webp','image/webp',23702,NULL);
        INSERT INTO assets (id,venue_id,kind,storage_path,content_type,byte_size,language)
        VALUES ('4507438c-bea1-4aab-961b-25d6f1e005ac',merchant,'MENU_IMAGE','/assets/sweeto/san-sebastian.webp','image/webp',9612,NULL);
        INSERT INTO assets (id,venue_id,kind,storage_path,content_type,byte_size,language)
        VALUES ('3c21f124-f6aa-40df-8456-f2fe675738a5',merchant,'MENU_IMAGE','/assets/sweeto/crunch-bowl.webp','image/webp',25026,NULL);
        INSERT INTO assets (id,venue_id,kind,storage_path,content_type,byte_size,language)
        VALUES ('defa77bb-9ff8-4652-9f45-1eca93e2555d',merchant,'MENU_IMAGE','/assets/sweeto/forest-cloud.webp','image/webp',19214,NULL);
        UPDATE venue_settings SET menu_items=$items$[
  {
    "id": "3a4b1c80-6427-410c-ad95-2a7192147e68",
    "photoId": "5dd1af6e-56e9-46b0-a6ce-431f9f3bef1a",
    "kcal": null,
    "allergens": "",
    "name": "Matylda czekoladowa",
    "summary": "Ciasto czekoladowe z płynną polewą",
    "description": "Gęste, intensywnie czekoladowe ciasto przykrywa warstwa błyszczącej, płynnej czekolady.",
    "translations": {
      "en": {
        "name": "Matylda chocolate cake",
        "summary": "Chocolate cake with a glossy glaze",
        "description": "Dense chocolate cake topped with a thick layer of glossy chocolate sauce."
      },
      "ru": {
        "name": "Шоколадная Матильда",
        "summary": "Шоколадный торт с глазурью",
        "description": "Плотный шоколадный торт под толстым слоем глянцевой шоколадной глазури."
      },
      "uk": {
        "name": "Шоколадна Матильда",
        "summary": "Шоколадний торт із блискучою глазур’ю",
        "description": "Насичений шоколадний торт під щедрим шаром густої шоколадної глазурі."
      },
      "ar": {
        "name": "كيكة ماتيلدا بالشوكولاتة",
        "summary": "كيكة شوكولاتة بطبقة لامعة",
        "description": "كيكة غنية بالشوكولاتة تعلوها طبقة سميكة من صلصة الشوكولاتة اللامعة."
      }
    }
  },
  {
    "id": "ea96cddf-c010-4039-b081-fbf198e30f72",
    "photoId": "4507438c-bea1-4aab-961b-25d6f1e005ac",
    "kcal": null,
    "allergens": "",
    "name": "San Sebastian z czekoladą",
    "summary": "Baskijski sernik z gorącą czekoladą",
    "description": "Baskijski sernik ma miękki, kremowy środek. Przy podaniu polewamy go gorącą czekoladą.",
    "translations": {
      "en": {
        "name": "Chocolate San Sebastian cheesecake",
        "summary": "Basque cheesecake with hot chocolate sauce",
        "description": "The centre of this Basque cheesecake is soft and creamy. Hot chocolate sauce is poured over the slice when served."
      },
      "ru": {
        "name": "Сан-Себастьян с шоколадом",
        "summary": "Баскский чизкейк с горячим шоколадом",
        "description": "У баскского чизкейка мягкая кремовая середина. Перед подачей кусок поливают горячим шоколадом."
      },
      "uk": {
        "name": "Сан-Себастьян із шоколадом",
        "summary": "Баскський чизкейк із гарячим шоколадом",
        "description": "Баскський чизкейк має ніжну кремову серединку. Перед подачею шматочок поливаємо гарячим шоколадом."
      },
      "ar": {
        "name": "تشيز كيك سان سيباستيان بالشوكولاتة",
        "summary": "تشيز كيك باسكي مع الشوكولاتة الساخنة",
        "description": "تشيز كيك باسكي بقلب كريمي طري، تُسكب عليه صلصة الشوكولاتة الساخنة عند التقديم."
      }
    }
  },
  {
    "id": "5d669655-37a5-4624-ab02-7eedf9d3b848",
    "photoId": "3c21f124-f6aa-40df-8456-f2fe675738a5",
    "kcal": null,
    "allergens": "",
    "name": "Chrupiący bowl",
    "summary": "Pistacja, truskawka i ciemna czekolada",
    "description": "Na spodzie znajdziesz ciemną czekoladę i chrupiący Secret Crunch Mix. Dalej gęsty krem pistacjowy, świeże truskawki i płynną czekoladę.",
    "translations": {
      "en": {
        "name": "Crunchy bowl",
        "summary": "Pistachio, strawberry and dark chocolate",
        "description": "Dark chocolate and Sweeto’s Secret Crunch Mix form the base. Thick pistachio cream, fresh strawberries and a drizzle of chocolate finish the bowl."
      },
      "ru": {
        "name": "Хрустящий боул",
        "summary": "Фисташка, клубника и тёмный шоколад",
        "description": "В основе тёмный шоколад и хрустящая смесь Secret Crunch Mix. Сверху густой фисташковый крем, свежая клубника и жидкий шоколад."
      },
      "uk": {
        "name": "Хрусткий боул",
        "summary": "Фісташка, полуниця та чорний шоколад",
        "description": "В основі — чорний шоколад і хрустка суміш Secret Crunch Mix від Sweeto. Зверху — густий фісташковий крем, свіжа полуниця та трохи рідкого шоколаду."
      },
      "ar": {
        "name": "وعاء الكرانش",
        "summary": "فراولة وفستق وشوكولاتة مقرمشة",
        "description": "قاعدة من الشوكولاتة الداكنة وخلطة سويتو المقرمشة، تعلوها كريمة الفستق الغنية والفراولة الطازجة ورشة من الشوكولاتة."
      }
    }
  },
  {
    "id": "6ae299c0-c75f-4b8d-97fe-81d6357200f1",
    "photoId": "defa77bb-9ff8-4652-9f45-1eca93e2555d",
    "kcal": null,
    "allergens": "",
    "name": "Królewska chmurka leśna",
    "summary": "Ciasto mleczne z owocami i czekoladą",
    "description": "Puszyste ciasto nasączamy mieszanką mlek. Na wierzch trafia delikatny serek śmietankowy, owoce i płynna czekolada.",
    "translations": {
      "en": {
        "name": "Forest cloud cake",
        "summary": "Milk-soaked cake with fruit and chocolate",
        "description": "The fluffy cake is soaked in a blend of milks, then topped with cream cheese, fruit and chocolate sauce."
      },
      "ru": {
        "name": "Королевское лесное облако",
        "summary": "Торт с молочной пропиткой, фруктами и шоколадом",
        "description": "Воздушный корж пропитывают молочной смесью. Сверху добавляют сливочный сыр, фрукты и жидкий шоколад."
      },
      "uk": {
        "name": "Королівська лісова хмаринка",
        "summary": "Молочний бісквіт із фруктами та шоколадом",
        "description": "Пухкий бісквіт просочуємо молочною сумішшю. Зверху додаємо вершковий сир, фрукти й рідкий шоколад."
      },
      "ar": {
        "name": "كيكة سحابة الغابة",
        "summary": "كيكة بالحليب والفواكه والشوكولاتة",
        "description": "كيكة هشة مشبعة بمزيج من الحليب، تعلوها كريمة الجبن والفواكه وصلصة الشوكولاتة."
      }
    }
  }
]$items$::jsonb
            WHERE venue_id=merchant;
    END IF;
END $import$;
COMMIT;
