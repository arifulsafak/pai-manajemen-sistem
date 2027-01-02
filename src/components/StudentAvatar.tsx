import { useEffect, useState } from 'react';
import { getStudentInitials, normalizeStudentPhotoUrl } from '../utils/studentPhotoUtils';

export type StudentAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface StudentAvatarProps {
  name: string;
  photoURL?: string | null;
  size?: StudentAvatarSize;
  className?: string;
}

const SIZE_CLASSES: Record<StudentAvatarSize, string> = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-20 w-20 text-xl',
};

export function StudentAvatar({
  name,
  photoURL,
  size = 'sm',
  className = '',
}: StudentAvatarProps) {
  const safeUrl = normalizeStudentPhotoUrl(photoURL);
  const [failedUrl, setFailedUrl] = useState<string>('');

  useEffect(() => {
    setFailedUrl('');
  }, [safeUrl]);

  const showImage = Boolean(safeUrl && failedUrl !== safeUrl);
  const initials = getStudentInitials(name);

  if (showImage) {
    return (
      <img
        src={safeUrl}
        alt={`Foto ${name}`}
        loading="lazy"
        onError={() => setFailedUrl(safeUrl)}
        className={`shrink-0 rounded-full border border-slate-200 bg-slate-100 object-cover ${SIZE_CLASSES[size]} ${className}`}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={`Avatar ${name}`}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-toska-200 bg-toska-50 font-bold text-toska-800 select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      {initials}
    </span>
  );
}
