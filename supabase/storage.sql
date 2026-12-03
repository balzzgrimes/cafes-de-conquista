-- =====================================================================
-- ARMAZENAMENTO DE FOTOS (Supabase Storage)
-- Rode depois do schema.sql. Cria a "pasta" pública 'fotos' com regras:
--   - qualquer pessoa vê as fotos
--   - visitante logado só envia para a própria pasta: fotos/<id-do-usuário>/...
--   - administradores enviam fotos oficiais em fotos/oficiais/...
--   - limite de 5 MB por arquivo e só imagens
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/avif'])
on conflict (id) do nothing;

create policy "fotos: leitura publica" on storage.objects for select
  using (bucket_id = 'fotos');

create policy "fotos: visitante envia na propria pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "fotos: visitante apaga as proprias" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "fotos: admin gerencia oficiais" on storage.objects for all to authenticated
  using (bucket_id = 'fotos' and public.eh_moderador())
  with check (bucket_id = 'fotos' and public.eh_moderador());
