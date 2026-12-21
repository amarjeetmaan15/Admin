import React from 'react';

interface AdminLogoProps {
  className?: string;
}

// Exact vector port of app/src/main/res/drawable/admin_logo.xml
export const AdminLogo: React.FC<AdminLogoProps> = ({ className = 'w-10 h-10' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    className={className}
    aria-label="Bustime Admin logo"
    role="img"
  >
    <path
      fill="#102B57"
      d="M14,2h72a12,12 0,0 1,12 12v72a12,12 0,0 1,-12 12h-72a12,12 0,0 1,-12 -12v-72a12,12 0,0 1,12 -12z"
    />
    <path
      fill="#FFC928"
      d="M12,76 C31,65 47,67 63,79 C72,86 81,86 91,78 L91,88 C79,96 66,93 56,87 C40,77 28,77 12,87z"
    />
    <path
      fill="#FFFFFF"
      d="M25,24 C25,20 28,17 32,17h36c4,0 7,3 7,7v34c0,4 -3,7 -7,7h-36c-4,0 -7,-3 -7,-7z"
    />
    <path fill="#1674D1" d="M31,24h38v27h-38z" />
    <path fill="#FFFFFF" d="M35,28h13v18h-13zM52,28h13v18h-13z" />
    <path
      fill="#102B57"
      d="M19,31h5v18h-5zM76,31h5v18h-5zM34,56a5,5 0,1 0,10 0a5,5 0,1 0,-10 0zM57,56a5,5 0,1 0,10 0a5,5 0,1 0,-10 0z"
    />
    <path
      fill="#FFC928"
      d="M72,10 C62,10 55,17 55,27 C55,39 72,53 72,53 C72,53 89,39 89,27 C89,17 82,10 72,10z"
    />
    <path
      fill="#E83E4D"
      d="M72,15 C65,15 60,20 60,27 C60,34 72,45 72,45 C72,45 84,34 84,27 C84,20 79,15 72,15z"
    />
    <path fill="#FFFFFF" d="M72,21a6,6 0,1 0,0 12a6,6 0,1 0,0 -12z" />
  </svg>
);
