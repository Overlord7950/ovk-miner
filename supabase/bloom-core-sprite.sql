UPDATE public.miners
SET image_url = '/miners/bloom-core.png#strip=33'
WHERE lower(regexp_replace(name, '[^A-Za-z0-9]', '', 'g')) = 'bloomcore';

SELECT id, name, image_url
FROM public.miners
WHERE lower(regexp_replace(name, '[^A-Za-z0-9]', '', 'g')) = 'bloomcore'
ORDER BY id;
