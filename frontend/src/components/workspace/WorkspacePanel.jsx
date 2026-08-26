import React from 'react';

export const WorkspacePanel = ({
  openTabs,
  activeTab,
  bancadaContent,
  arena2dContent,
  arena3dContent,
  eventsContent,
  codeContent
}) => {
  return (
    <div className="flex-1 relative overflow-hidden h-full">
      {openTabs.map(tab => {
        const isVisible = activeTab === tab.id;
        
        let content = null;
        if (tab.id === 'bancada') content = bancadaContent;
        else if (tab.id === 'arena2d') content = arena2dContent;
        else if (tab.id === 'arena3d') content = arena3dContent;
        else if (tab.id === 'events') content = eventsContent;
        else if (tab.id === 'code') content = codeContent;

        return (
          <div 
            key={tab.id} 
            className={isVisible ? 'absolute inset-0 w-full h-full z-10' : 'absolute inset-0 w-full h-full invisible pointer-events-none z-0'}
          >
            {content}
          </div>
        );
      })}
    </div>
  );
};
export default WorkspacePanel;
