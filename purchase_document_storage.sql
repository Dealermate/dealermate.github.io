alter table public.purchase_records add column document_photos jsonb not null default '[]'::jsonb;
alter table public.purchase_records add constraint purchase_document_photos_array check (jsonb_typeof(document_photos) = 'array' and jsonb_array_length(document_photos) <= 10 and octet_length(document_photos::text) <= 12000);
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('purchase-documents','purchase-documents',false,2500000,array['image/jpeg']);
create policy purchase_documents_select_own on storage.objects for select to authenticated using (bucket_id='purchase-documents' and (storage.foldername(name))[1]=(select auth.uid()::text));
create policy purchase_documents_insert_own on storage.objects for insert to authenticated with check (bucket_id='purchase-documents' and (storage.foldername(name))[1]=(select auth.uid()::text));
create policy purchase_documents_delete_own on storage.objects for delete to authenticated using (bucket_id='purchase-documents' and (storage.foldername(name))[1]=(select auth.uid()::text));
comment on column public.purchase_records.document_photos is 'Private purchase-document storage manifest; never included in public vehicle reports or inventory.';
