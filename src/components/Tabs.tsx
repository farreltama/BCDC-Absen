interface TabsProps {
  label: string;
  tabs: readonly { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
}

export function Tabs({ label, tabs, active, onChange }: TabsProps) {
  return (
    <nav aria-label={label} className="page-tabs">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-current={tab.id === active ? 'page' : undefined}
          onClick={() => onChange(tab.id)}
          className="page-tab"
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
