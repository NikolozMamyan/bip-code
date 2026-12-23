/** Cristal, la monnaie du jeu. */
export function Crystal({ size = 18 }: { size?: number }) {
  return (
    <svg className="crystal-ico" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 1.5L20 8.500 12 22.500 4 8.500z" fill="#5FD3FF" /><path d="M12 1.5L20 8.500H4z" fill="#CFF4FF" /><path d="M8.500 8.500L12 22.500 15.500 8.500 12 1.500z" fill="#9BE7FF" /><path d="M8.500 8.500L12 1.500l3.500 7z" fill="#FFF" />
    </svg>
  )
}
