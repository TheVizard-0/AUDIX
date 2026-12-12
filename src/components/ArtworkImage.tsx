import React, { useState } from 'react';
import { Disc3, Film } from 'lucide-react';

interface ArtworkImageProps {
  src?: string;
  alt: string;
  variant?: 'music' | 'video';
  className?: string;
  circular?: boolean;
  spinning?: boolean;
}

export const ArtworkImage: React.FC<ArtworkImageProps> = ({
  src,
  alt,
  variant = 'music',
  className = 'w-12 h-12',
  circular = false,
  spinning = false,
}) => {
  const [failed, setFailed] = useState(false);

  const shapeClass = circular ? 'rounded-full' : 'rounded-2xl';
  const spinClass = spinning ? 'animate-vinyl' : '';

  if (!src || failed) {
    return (
      <div
        className={`${className} ${shapeClass} ${spinClass} flex items-center justify-center shrink-0 select-none overflow-hidden`}
        style={{
          background:
            'radial-gradient(circle at 30% 25%, var(--accent-soft), var(--bg-inset) 78%)',
          border: '1px solid var(--border-subtle)',
        }}
        aria-label={alt}
      >
        {variant === 'video' ? (
          <Film className="w-1/3 h-1/3" style={{ color: 'var(--accent)' }} />
        ) : (
          <Disc3 className="w-2/5 h-2/5" style={{ color: 'var(--accent)' }} />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} ${shapeClass} ${spinClass} object-cover shrink-0 select-none`}
    />
  );
};
