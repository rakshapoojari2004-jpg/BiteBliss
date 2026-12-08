import { requireSupabase } from './supabaseClient';
import { ALLOWED_BRAND_MIME_TYPES, ALLOWED_IMAGE_MIME_TYPES, validateImageFile } from '../utils/validators';

export async function uploadBucketImage({ bucket, folder = '', file }) {
  const allowed = bucket === 'brand-assets' ? ALLOWED_BRAND_MIME_TYPES : ALLOWED_IMAGE_MIME_TYPES;
  const validationError = validateImageFile(file, allowed);
  if (validationError) {
    throw new Error(validationError);
  }

  const client = requireSupabase();
  const safeExt = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
  const uniqueName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${safeExt}`;
  const path = folder ? `${folder.replace(/\/+$/, '')}/${uniqueName}` : uniqueName;

  const { error: uploadError } = await client.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  });

  if (uploadError) throw uploadError;

  const { data } = client.storage.from(bucket).getPublicUrl(path);
  return {
    storage_path: path,
    image_url: data.publicUrl,
  };
}

export async function deleteBucketImage({ bucket, storagePath }) {
  if (!storagePath) return;
  const client = requireSupabase();
  const { error } = await client.storage.from(bucket).remove([storagePath]);
  if (error) throw error;
}
