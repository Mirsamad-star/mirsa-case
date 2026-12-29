import { Camera } from 'lucide-react';
import { post } from '../lib/api';

// Shrinks the picked photo (phone or computer) before sending it.
export function UploadButton({ kind, id }: { kind: 'avatar' | 'case'; id?: number }) {
  async function pick(file?: File) {
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 384 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = bmp.width * k; cv.height = bmp.height * k;
      const g = cv.getContext('2d')!;
      g.fillStyle = '#10131b'; g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(bmp, 0, 0, cv.width, cv.height);
      await post('/api/auth/image', { kind, id, data: cv.toDataURL('image/jpeg', 0.82) });
      location.reload();
    } catch { window.alert('Rasm yuklanmadi'); }
  }
  return (
    <label className="absolute bottom-0 right-0 z-10 cursor-pointer rounded-full bg-gold-400 p-2 text-black shadow-lg" title="Rasm yuklash">
      <Camera size={16} />
      <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </label>
  );
}
