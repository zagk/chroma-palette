import { House, Images, LayoutGrid } from 'lucide-react';

interface MobileNavProps {
  activeSection: string;
}

const ITEMS = [
  { id: 'studio', label: '스튜디오', href: '#studio', Icon: House },
  { id: 'explore', label: '탐색', href: '#explore', Icon: LayoutGrid },
  { id: 'extract', label: '이미지 추출', href: '#extract', Icon: Images },
];

export function MobileNav({ activeSection }: MobileNavProps) {
  return (
    <nav className="mobile-nav" aria-label="모바일 주요 섹션">
      {ITEMS.map(({ id, label, href, Icon }) => {
        const active = activeSection === id;
        return (
          <a
            key={id}
            href={href}
            className={`mobile-nav__item${active ? ' is-active' : ''}`}
            aria-current={active ? 'location' : undefined}
          >
            <Icon size={19} strokeWidth={active ? 2.3 : 2} />
            <span>{label}</span>
          </a>
        );
      })}
    </nav>
  );
}
