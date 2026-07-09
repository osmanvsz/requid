export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-20 border-t border-border px-4 py-10 text-muted-foreground">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 sm:flex-row sm:items-start sm:text-left">
        <p className="m-0 text-sm">&copy; {year} Requid. Todos los derechos reservados.</p>
      </div>
    </footer>
  );
}
