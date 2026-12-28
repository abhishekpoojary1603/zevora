-- ============================================================================
-- Zevora Canonical Catalogue Seed (Supabase PostgreSQL)
-- Preserves EVERY exact collection, tagline, tier price (INTEGER PAISE),
-- cumulative product link, stock level, and add-on rule.
-- NO default admin password and NO real customer data!
-- ============================================================================

-- 1. Collections
INSERT INTO public.collections (slug, name, tagline, description, image_path, float_delay, float_duration, mood_config)
VALUES
  ('gentlemans-affair', 'Gentleman''s Affair', 'For the man whose presence speaks more than words',
   'Refined everyday keepsakes wrapped in midnight navy velvet and brushed antique gold ribbon.',
   '/assets/collections/gentlemans-affair.jpg', 0, 5.4,
   '{"primary":"#0E1B33","secondary":"#1B2D4E","accent":"#C9A45C","particleType":"gold-dust"}'::jsonb),
  ('girls-self-love', 'Girls'' Self Love', 'She deserves something special',
   'Soft rose, warm peach, and comforting self-care treasures crafted to feel like a warm hug.',
   '/assets/collections/girls-self-love.jpg', 0.7, 6.1,
   '{"primary":"#C84B65","secondary":"#F3B4A4","accent":"#E88B9D","particleType":"hearts"}'::jsonb),
  ('a-rose-and-petals', 'A Rose and Petals', 'This gift speaks without words',
   'Timeless crimson romance, preserved blooms, and heartfelt keepsakes drenched in blush warmth.',
   '/assets/collections/a-rose-and-petals.jpg', 1.3, 5.7,
   '{"primary":"#7D1528","secondary":"#B32D47","accent":"#F5CBD3","particleType":"petals"}'::jsonb),
  ('daisy-treatment', 'Daisy Treatment', 'Because every girl deserves her fairy tale',
   'Butter yellow sunlight, soft lavender dreams, and delicate daisies made for whimsical hearts.',
   '/assets/collections/daisy-treatment.jpg', 0.4, 6.4,
   '{"primary":"#6D5499","secondary":"#F5DE8A","accent":"#FFFFFF","particleType":"daisies"}'::jsonb)
ON CONFLICT (slug) DO NOTHING;

-- 2. Hampers (Exact prices in integer paise)
INSERT INTO public.hampers (collection_id, tier, name, subtitle, price_paise, product_count, badge, highlights)
SELECT c.id, v.tier::public.hamper_tier, v.name, v.subtitle, v.price_paise, v.product_count, v.badge, v.highlights::jsonb
FROM (VALUES
  ('gentlemans-affair','MIN','Min','4 signature essentials',100000,4,NULL,'["Customisable keychain, wallet, pen & mug","Midnight navy ribbon wrapping","Printed gift note"]'),
  ('gentlemans-affair','PREMIUM','Premium','5 curated keepsakes',150000,5,'Most Loved','["Includes everything in Min","Adds a classic timepiece watch","Wax-sealed envelope card"]'),
  ('gentlemans-affair','LUXURY','Luxury','6 grand statement gifts',200000,6,'Grand Gesture','["Includes everything in Premium","Adds an artisanal eau de parfum","Velvet keepsake presentation box"]'),
  ('girls-self-love','MIN','Min','4 cozy self-care pieces',60000,4,NULL,'["Bracelet, purse, scented candle & keychain","Peach tissue & satin bow","Personalised note card"]'),
  ('girls-self-love','PREMIUM','Premium','5 pampering treasures',80000,5,'Most Loved','["Includes everything in Min","Adds a custom ceramic mug","Rose-gold ribbon detailing"]'),
  ('girls-self-love','LUXURY','Luxury','6 dreamy indulgence items',100000,6,'Complete Ritual','["Includes everything in Premium","Adds a gentle skincare kit","Hardcover blush keepsake box"]'),
  ('a-rose-and-petals','MIN','Min','4 romantic keepsakes',60000,4,NULL,'["Preserved rose, greeting card, keychain & bracelet","Scattered blush petals inside","Crimson satin ribbon"]'),
  ('a-rose-and-petals','PREMIUM','Premium','5 heartfelt treasures',80000,5,'Most Loved','["Includes everything in Min","Adds a rose-scented candle","Gold-foil love letter sleeve"]'),
  ('a-rose-and-petals','LUXURY','Luxury','6 unforgettable keepsakes',100000,6,'Forever Classic','["Includes everything in Premium","Adds a delicate keepsake pendant","Velvet-lined crimson gift box"]'),
  ('daisy-treatment','MIN','Min','4 whimsical favourites',40000,4,NULL,'["Hair clips, keychain, bracelet & pouch","Butter yellow & lavender tissue","Fairy-tale gift tag"]'),
  ('daisy-treatment','PREMIUM','Premium','5 charming delights',60000,5,'Most Loved','["Includes everything in Min","Adds a pastel daisy purse","Sheer organza ribbon tie"]'),
  ('daisy-treatment','LUXURY','Luxury','6 enchanting keepsakes',80000,6,'Fairy Tale Box','["Includes everything in Premium","Adds a warm glow night lamp","Lavender-scented keepsake box"]')
) AS v(slug, tier, name, subtitle, price_paise, product_count, badge, highlights)
JOIN public.collections c ON c.slug = v.slug
ON CONFLICT (collection_id, tier) DO NOTHING;

-- 3. Add-ons (Exact charges & collection eligibility)
INSERT INTO public.addons (code, name, tagline, description, price_paise, sort_order, image_path, allow_name, name_max_length, allow_upload)
VALUES
  ('RESIN_ART', 'Resin Art', 'Preserve a memory forever in glossy botanical resin',
   'Choose a keepsake frame or keychain, pick your tint, add a name, and upload a favourite photo.',
   25000, 1, '/assets/addons/resin-frame.svg', true, 16, true),
  ('MYSTERY_BOX', 'Mystery Box', 'A sealed secret tucked inside with extra love',
   'We keep the contents completely secret until they untie the ribbon. Always worth more than its tag!',
   19900, 2, '/assets/addons/mystery-box.svg', false, 0, false),
  ('DOLL', 'Doll', 'An original fairy-tale keepsake doll crafted just for her',
   'Choose a classic fairytale-inspired character name and dress palette. Original Zevora illustration artwork.',
   24900, 3, NULL, false, 0, false)
ON CONFLICT (code) DO NOTHING;

-- Resin Art -> ALL 4 collections
INSERT INTO public.addon_rules (addon_id, collection_id, allowed_variants, allowed_colors)
SELECT a.id, c.id,
  '[{"id":"frame","name":"Resin Frame"},{"id":"keychain","name":"Resin Keychain"}]'::jsonb,
  '[{"name":"Champagne Gold","hex":"#C9A45C"},{"name":"Blush Rose","hex":"#E3A4B0"},{"name":"Crimson Petal","hex":"#8A1C32"},{"name":"Midnight Navy","hex":"#142442"},{"name":"Lavender Mist","hex":"#B8A4DC"},{"name":"Clear Pearl","hex":"#EAE5DD"}]'::jsonb
FROM public.addons a, public.collections c
WHERE a.code = 'RESIN_ART'
ON CONFLICT (addon_id, collection_id) DO NOTHING;

-- Mystery Box -> ALL EXCEPT Gentleman's Affair
INSERT INTO public.addon_rules (addon_id, collection_id)
SELECT a.id, c.id
FROM public.addons a, public.collections c
WHERE a.code = 'MYSTERY_BOX' AND c.slug <> 'gentlemans-affair'
ON CONFLICT (addon_id, collection_id) DO NOTHING;

-- Doll -> Daisy Treatment ONLY
INSERT INTO public.addon_rules (addon_id, collection_id, allowed_characters, allowed_colors)
SELECT a.id, c.id,
  '[{"id":"aurora","name":"Aurora"},{"id":"ariel","name":"Ariel"},{"id":"rapunzel","name":"Rapunzel"},{"id":"cinderella","name":"Cinderella"},{"id":"jasmine","name":"Jasmine"}]'::jsonb,
  '[{"name":"Green","hex":"#6BA382"},{"name":"Blue","hex":"#7FA8D9"},{"name":"Yellow","hex":"#F0D06B"},{"name":"White","hex":"#F5F2EC"}]'::jsonb
FROM public.addons a, public.collections c
WHERE a.code = 'DOLL' AND c.slug = 'daisy-treatment'
ON CONFLICT (addon_id, collection_id) DO NOTHING;

-- Default Payment QR setting placeholder
INSERT INTO public.app_settings (key, value)
VALUES ('payment_qr', '{"storagePath": null, "upiLabel": "zevora.gifts@upi (placeholder)", "version": 0}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 4. Products (24 items), inventory, and cumulative hamper_products
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('ga-keychain','Keychain','Accessories','Brushed metal and faux-leather engraved keychain crafted for everyday poise.',19900,'/assets/products/ga-keychain.jpg','center',true,10,true,60,'[{"name":"Midnight Navy","hex":"#142442"},{"name":"Espresso Brown","hex":"#4A2C20"},{"name":"Charcoal Black","hex":"#232326"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 28, 0, 6 FROM public.products WHERE slug='ga-keychain' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 0 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='ga-keychain' WHERE c.slug='gentlemans-affair' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('ga-wallet','Wallet','Everyday Carry','Slim bifold matte leatherette wallet with a bespoke gold-foil name strip.',34900,'/assets/products/ga-wallet.jpg','bottom',true,12,true,60,'[{"name":"Tan Cognac","hex":"#8F5A32"},{"name":"Classic Black","hex":"#1E1E21"},{"name":"Deep Navy","hex":"#132542"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 19, 0, 5 FROM public.products WHERE slug='ga-wallet' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 1 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='ga-wallet' WHERE c.slug='gentlemans-affair' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('ga-pen','Pen','Stationery','Weighted metallic ballpoint pen with antique gold trim and fine laser engraving.',17900,'/assets/products/ga-pen.svg','center',true,14,true,60,'[{"name":"Obsidian Gold","hex":"#1F1F24"},{"name":"Royal Navy","hex":"#182C4F"},{"name":"Champagne","hex":"#C9A45C"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 34, 0, 8 FROM public.products WHERE slug='ga-pen' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 2 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='ga-pen' WHERE c.slug='gentlemans-affair' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('ga-mug','Mug','Lifestyle','Matte stoneware coffee mug with refined metallic lettering for slow mornings.',27900,'/assets/products/ga-mug.jpg','center',true,14,true,60,'[{"name":"Matte Navy","hex":"#142442"},{"name":"Slate Black","hex":"#282B30"},{"name":"Warm Cream","hex":"#EFE6D8"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 22, 0, 5 FROM public.products WHERE slug='ga-mug' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 3 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='ga-mug' WHERE c.slug='gentlemans-affair' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('ga-watch','Watch','Timepieces','Minimalist analog dress watch with a satin sunburst dial and engraved backplate.',49900,'/assets/products/ga-watch.svg','badge',true,12,true,60,'[{"name":"Midnight Gold","hex":"#12213B"},{"name":"Walnut Bronze","hex":"#5C3B28"},{"name":"Onyx Silver","hex":"#26282E"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 4, 0, 5 FROM public.products WHERE slug='ga-watch' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 4 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='ga-watch' WHERE c.slug='gentlemans-affair' AND h.tier::text IN ('PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('ga-perfume','Perfume','Fragrance','Small-batch amber, cedarwood, and bergamot eau de parfum with custom label.',54900,'/assets/products/ga-perfume.svg','center',true,14,true,60,'[{"name":"Smoked Amber","hex":"#7A4A23"},{"name":"Noir Reserve","hex":"#1D1D22"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 11, 0, 4 FROM public.products WHERE slug='ga-perfume' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 5 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='ga-perfume' WHERE c.slug='gentlemans-affair' AND h.tier::text IN ('LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('gs-bracelet','Bracelet','Jewellery','Dainty rose-gold charm bracelet with an engraved keepsake disc.',16900,'/assets/products/gs-bracelet.jpg','badge',true,10,true,60,'[{"name":"Rose Gold","hex":"#D99992"},{"name":"Warm Gold","hex":"#C9A45C"},{"name":"Soft Pearl","hex":"#F3ECE7"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 25, 0, 6 FROM public.products WHERE slug='gs-bracelet' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 6 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='gs-bracelet' WHERE c.slug='girls-self-love' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('gs-purse','Purse','Accessories','Soft quilted mini clutch purse finished with a delicate gold zipper pull.',21900,'/assets/products/gs-purse.jpg','bottom',true,10,true,60,'[{"name":"Blush Rose","hex":"#E3A4AF"},{"name":"Soft Peach","hex":"#F2C0A9"},{"name":"Ivory Cream","hex":"#F6EEE6"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 14, 0, 5 FROM public.products WHERE slug='gs-purse' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 7 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='gs-purse' WHERE c.slug='girls-self-love' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('gs-candle','Scented Candle','Self-Care','Hand-poured vanilla peony soy candle in a frosted glass jar with custom label.',18900,'/assets/products/gs-candle.jpg','center',true,16,true,60,'[{"name":"Peony Pink","hex":"#E7B0BA"},{"name":"Peach Blossom","hex":"#F4C7B0"},{"name":"Vanilla Cream","hex":"#F6ECDF"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 30, 0, 6 FROM public.products WHERE slug='gs-candle' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 8 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='gs-candle' WHERE c.slug='girls-self-love' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('gs-keychain','Keychain','Accessories','Tassel charm keychain with translucent pastel acrylic initial tag.',11900,'/assets/products/gs-keychain.jpg','center',true,10,true,60,'[{"name":"Dusty Rose","hex":"#D48A98"},{"name":"Apricot","hex":"#EAB69F"},{"name":"Champagne","hex":"#D6BC8B"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 36, 0, 8 FROM public.products WHERE slug='gs-keychain' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 9 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='gs-keychain' WHERE c.slug='girls-self-love' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('gs-mug','Mug','Lifestyle','Speckled blush ceramic tea mug with custom calligraphy printed cleanly on the side.',22900,'/assets/products/gs-mug.jpg','center',true,14,true,60,'[{"name":"Blush Ceramic","hex":"#F1CCD2"},{"name":"Warm Peach","hex":"#F7D4C1"},{"name":"Milk White","hex":"#F8F4F0"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 17, 0, 5 FROM public.products WHERE slug='gs-mug' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 10 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='gs-mug' WHERE c.slug='girls-self-love' AND h.tier::text IN ('PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('gs-skincare','Skincare Kit','Self-Care','Gentle travel ritual featuring lip balm, rosewater mist, and silky hand cream.',34900,'/assets/products/gs-skincare.jpg','bottom',true,14,true,60,'[{"name":"Rose Dew","hex":"#E9AEB9"},{"name":"Honey Peach","hex":"#F4C5AA"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 3, 0, 5 FROM public.products WHERE slug='gs-skincare' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 11 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='gs-skincare' WHERE c.slug='girls-self-love' AND h.tier::text IN ('LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('rp-rose','Preserved Rose','Botanicals','Real preserved velvet rose nestled under a crystal-clear keepsake bell jar.',24900,'/assets/products/rp-rose.svg','bottom',true,14,true,60,'[{"name":"Deep Crimson","hex":"#8E162B"},{"name":"Blush Pink","hex":"#E9A7B4"},{"name":"Ivory White","hex":"#F6EFE9"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 15, 0, 5 FROM public.products WHERE slug='rp-rose' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 12 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='rp-rose' WHERE c.slug='a-rose-and-petals' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('rp-card','Greeting Card','Paper Goods','Cotton-textured folded keepsake card adorned with a crimson ribbon seal.',9900,'/assets/products/rp-card.svg','center',true,18,true,80,'[{"name":"Crimson Seal","hex":"#7F1527"},{"name":"Blush Ribbon","hex":"#E6A6B2"},{"name":"Gold Foil","hex":"#C9A45C"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 48, 0, 10 FROM public.products WHERE slug='rp-card' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 13 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='rp-card' WHERE c.slug='a-rose-and-petals' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('rp-keychain','Keychain','Accessories','Clear botanical heart keychain encapsulating real dried rose petals and gold leaf.',12900,'/assets/products/rp-keychain.svg','center',true,10,true,60,'[{"name":"Ruby Petal","hex":"#9D1D34"},{"name":"Blush Petal","hex":"#E8A5B3"},{"name":"Gold Flake","hex":"#C9A45C"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 27, 0, 6 FROM public.products WHERE slug='rp-keychain' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 14 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='rp-keychain' WHERE c.slug='a-rose-and-petals' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('rp-bracelet','Bracelet','Jewellery','Fine chain bracelet with an enamelled tiny rosebud charm and initial tag.',17900,'/assets/products/rp-bracelet.svg','badge',true,10,true,60,'[{"name":"Gold Crimson","hex":"#C9A45C"},{"name":"Rose Blush","hex":"#D9999B"},{"name":"Silver Mist","hex":"#CFCFD4"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 20, 0, 5 FROM public.products WHERE slug='rp-bracelet' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 15 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='rp-bracelet' WHERE c.slug='a-rose-and-petals' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('rp-candle','Scented Candle','Self-Care','Velvet damask rose and sandalwood candle topped with dried rose petals.',23900,'/assets/products/rp-candle.svg','center',true,16,true,60,'[{"name":"Crimson Glass","hex":"#7D172B"},{"name":"Blush Glass","hex":"#E9BCC5"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 13, 0, 4 FROM public.products WHERE slug='rp-candle' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 16 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='rp-candle' WHERE c.slug='a-rose-and-petals' AND h.tier::text IN ('PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('rp-pendant','Pendant','Jewellery','Delicate oval locket pendant with engraved initials in a velvet keepsake pouch.',34900,'/assets/products/rp-pendant.svg','badge',true,8,true,60,'[{"name":"Antique Gold","hex":"#C9A45C"},{"name":"Rose Gold","hex":"#D9978F"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 9, 0, 4 FROM public.products WHERE slug='rp-pendant' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 17 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='rp-pendant' WHERE c.slug='a-rose-and-petals' AND h.tier::text IN ('LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('dt-hairclips','Hair Clips','Accessories','Set of pastel pearl and enameled daisy hair clips on an illustrated card.',9900,'/assets/products/dt-hairclips.svg','bottom',true,12,true,60,'[{"name":"Butter Yellow","hex":"#F3D878"},{"name":"Soft Lavender","hex":"#B9A3DE"},{"name":"Daisy White","hex":"#F7F5F0"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 40, 0, 8 FROM public.products WHERE slug='dt-hairclips' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 18 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='dt-hairclips' WHERE c.slug='daisy-treatment' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('dt-keychain','Keychain','Accessories','Playful acrylic daisy charm keychain personalised with her name in gold.',9900,'/assets/products/dt-keychain.svg','center',true,10,true,60,'[{"name":"Lemon Butter","hex":"#F6DF87"},{"name":"Lilac Dream","hex":"#C2B0E3"},{"name":"Pearl White","hex":"#FAF8F5"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 32, 0, 6 FROM public.products WHERE slug='dt-keychain' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 19 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='dt-keychain' WHERE c.slug='daisy-treatment' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('dt-bracelet','Bracelet','Jewellery','Whimsical beaded daisy chain bracelet with a delicate initial charm.',11900,'/assets/products/dt-bracelet.svg','badge',true,8,true,60,'[{"name":"Sunbeam","hex":"#F2D36D"},{"name":"Lavender","hex":"#B7A2DB"},{"name":"Pure Ivory","hex":"#F4F1EA"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 24, 0, 6 FROM public.products WHERE slug='dt-bracelet' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 20 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='dt-bracelet' WHERE c.slug='daisy-treatment' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('dt-pouch','Pouch','Accessories','Soft quilted cotton zip pouch scattered with embroidered white daisies.',12900,'/assets/products/dt-pouch.svg','bottom',true,12,true,60,'[{"name":"Soft Lavender","hex":"#C9BBE5"},{"name":"Butter Cream","hex":"#F7E7A8"},{"name":"Cloud White","hex":"#F5F4F1"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 18, 0, 5 FROM public.products WHERE slug='dt-pouch' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 21 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='dt-pouch' WHERE c.slug='daisy-treatment' AND h.tier::text IN ('MIN','PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('dt-purse','Purse','Accessories','Compact pastel saddle purse with dainty daisy clasp and monogram tag.',23900,'/assets/products/dt-purse.svg','bottom',true,10,true,60,'[{"name":"Butter Yellow","hex":"#F4DF90"},{"name":"Lavender Mist","hex":"#C8B8E3"},{"name":"Alabaster","hex":"#F4F2EE"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 12, 0, 4 FROM public.products WHERE slug='dt-purse' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 22 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='dt-purse' WHERE c.slug='daisy-treatment' AND h.tier::text IN ('PREMIUM','LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
INSERT INTO public.products (slug, name, category, description, ref_price_paise, image_path, preview_area, allow_name, name_max_length, allow_note, note_max_length, color_options) VALUES ('dt-nightlamp','Night Lamp','Room Decor','Warm glowing crystal-ball daisy night lamp resting on a natural wooden base.',29900,'/assets/products/dt-nightlamp.svg','bottom',true,14,true,60,'[{"name":"Warm Amber","hex":"#F6CF7B"},{"name":"Soft Lilac","hex":"#C8B6E8"},{"name":"Moon White","hex":"#F5F5FA"}]'::jsonb) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.inventory (product_id, on_hand_qty, reserved_qty, low_stock_threshold) SELECT id, 4, 0, 5 FROM public.products WHERE slug='dt-nightlamp' ON CONFLICT (product_id) DO NOTHING;
INSERT INTO public.hamper_products (hamper_id, product_id, sort_order) SELECT h.id, pr.id, 23 FROM public.hampers h JOIN public.collections c ON c.id=h.collection_id JOIN public.products pr ON pr.slug='dt-nightlamp' WHERE c.slug='daisy-treatment' AND h.tier::text IN ('LUXURY') ON CONFLICT (hamper_id, product_id) DO NOTHING;
