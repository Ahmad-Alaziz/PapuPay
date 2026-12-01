export interface PapayaMarkProps {
  className?: string;
}

export const PapayaMark = ({ className }: PapayaMarkProps) => {
  return (
    <svg className={className} viewBox="0 0 100 104" fill="none" aria-hidden="true">
      <path d="M72 30C70 16 79 5 96 4C97 21 86 31 72 30Z" fill="#32754C" />
      <path
        d="M55 22C70 13 83 21 85 38C86 47 83 55 84 67C85 87 73 99 53 101C31 103 11 95 8 79C4 61 19 47 33 37C42 31 48 26 55 22Z"
        fill="#FF7938"
      />
      <path
        d="M64 23C78 24 83 35 80 49C77 59 82 75 74 87C64 99 43 101 26 94C21 92 20 86 24 77L64 23Z"
        fill="#FF9E47"
      />
      <path
        d="M59 35C66 30 72 35 71 43C69 52 72 59 70 70C67 83 56 91 43 90C33 90 26 84 28 75C31 61 45 45 59 35Z"
        fill="#FFF0CF"
      />
      <g transform="rotate(16 50 65)" fill="#103125">
        <rect x="46" y="46" width="5" height="5" rx="1.3" />
        <rect x="57" y="47" width="4" height="4" rx="1.1" />
        <path
          fillRule="evenodd"
          d="M40 53h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2 4v3h3v-3h-3Z"
        />
        <path
          fillRule="evenodd"
          d="M56 55h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2 4v3h3v-3h-3Z"
        />
        <rect x="49" y="63" width="4" height="4" rx="1" />
        <rect x="35" y="67" width="4.5" height="4.5" rx="1.1" />
        <rect x="42" y="67" width="4" height="4" rx="1" />
        <rect x="56" y="69" width="5" height="4" rx="1" />
        <rect x="48" y="71" width="5" height="5" rx="1.2" />
        <path
          fillRule="evenodd"
          d="M36 74h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2 4v3h3v-3h-3Z"
        />
        <rect x="54" y="77" width="5" height="5" rx="1.3" />
        <rect x="48" y="82" width="4.5" height="4.5" rx="1.2" />
      </g>
    </svg>
  );
};
