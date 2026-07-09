import { Link } from '@tanstack/react-router';
import UserMenu from './userMenu';

export default function Header() {
  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:py-4">
        <Link to="/" className="text-lg font-semibold text-foreground shadow-xs hover:text-primary">
          Requid
        </Link>

        <div className="flex items-center gap-3">
          {/* <ThemeToggle /> */}
          <UserMenu />
        </div>
      </nav>
    </header>
  );
}
