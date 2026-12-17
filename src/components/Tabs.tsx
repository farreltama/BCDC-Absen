interface TabsProps {
  label: string;
  tabs: readonly { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
}

export function Tabs({ label, tabs, active, onChange }: TabsProps) {
  return (
    <nav aria-label={label} className="mb-4 flex gap-1.5 overflow-x-auto border-b border-slate-200 pb-2">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-current={tab.id === active ? 'page' : undefined}
          onClick={() => onChange(tab.id)}
          className={`min-h-10 shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${
            tab.id === active ? 'bg-teal-600 text-white' : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
