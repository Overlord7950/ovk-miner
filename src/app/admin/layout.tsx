export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen adm-shell text-white isolate overflow-x-hidden">
      {children}
    </div>
  );
}
