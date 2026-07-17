import React from 'react';
import TabButton from './TabButton';
import TabAddMenu from './TabAddMenu';

export const TabBar = ({ openTabs, activeTab, onSelectTab, onCloseTab, onAddTab }) => {
  return (
    <div className="h-10 bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0 select-none">
      <div className="flex h-full overflow-x-auto scrollbar-none">
        {openTabs.map(tab => (
          <TabButton 
            key={tab.id}
            tab={tab}
            activeTab={activeTab}
            onSelect={onSelectTab}
            onClose={onCloseTab}
          />
        ))}
        <TabAddMenu openTabs={openTabs} onAdd={onAddTab} />
      </div>
      <div className="px-4 text-[8px] font-mono text-slate-600 uppercase font-black tracking-widest hidden sm:block">
        Maker Lab v3
      </div>
    </div>
  );
};
export default TabBar;
