import React, { useId } from 'react';

export const Logo: React.FC<{ size?: number }> = ({ size = 34 }) => {
  const gradId = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F2942" />
          <stop offset="56%" stopColor="#164463" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${gradId})`} />
      <circle cx="32" cy="32" r="22" stroke="#99F6E4" strokeOpacity="0.45" strokeWidth="1.5" />
      <rect x="16" y="28" width="3.2" height="10" rx="1.6" fill="#F7F5F0" />
      <rect x="21.2" y="24" width="3.2" height="18" rx="1.6" fill="#F7F5F0" />
      <rect x="26.4" y="19.5" width="3.2" height="27" rx="1.6" fill="#99F6E4" />
      <rect x="31.6" y="15.5" width="3.2" height="35" rx="1.6" fill="#F59E0B" />
      <rect x="36.8" y="22" width="3.2" height="22" rx="1.6" fill="#F7F5F0" />
      <rect x="42" y="18" width="3.2" height="30" rx="1.6" fill="#99F6E4" />
      <rect x="47.2" y="26" width="3.2" height="14" rx="1.6" fill="#F7F5F0" />
      <circle cx="48" cy="16" r="3.4" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.1" />
    </svg>
  );
};
