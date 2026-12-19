import React, { useState } from 'react';
import {
  Scale,
  Building2,
  Gavel,
  FileText,
  Shield,
  Briefcase,
  BookOpen,
  Landmark,
} from 'lucide-react';

export const ServiceIcon: React.FC<{ name: string; className?: string }> = ({
  name,
  className = 'h-6 w-6',
}) => {
  switch (name) {
    case 'Building2':
      return <Building2 className={className} />;
    case 'Gavel':
      return <Gavel className={className} />;
    case 'FileText':
      return <FileText className={className} />;
    case 'Shield':
      return <Shield className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'BookOpen':
      return <BookOpen className={className} />;
    case 'Landmark':
      return <Landmark className={className} />;
    case 'Scale':
    default:
      return <Scale className={className} />;
  }
};

export const SafeImage: React.FC<{
  src?: string | null;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}> = ({ src, alt, className = 'h-full w-full object-cover', fallbackTitle }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        aria-label={alt}
        className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1A1D24] via-[#111318] to-[#232730] p-4 text-center"
      >
        <Scale className="h-8 w-8 text-[#B89A62]/70" />
        {fallbackTitle && (
          <span className="mt-2 text-xs font-medium text-[#E8E6E1]/80 line-clamp-2">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
