import type { ElementType } from 'react';

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from '#/components/ui/sidebar';
import type { WorkspaceSection } from '../types';

export interface SidebarSectionItem {
  key: WorkspaceSection;
  label: string;
  icon: ElementType;
  badge?: number;
}

interface SidebarSectionsNavProps {
  items: SidebarSectionItem[];
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
}

export function SidebarSectionsNav({ items, activeSection, onSelectSection }: SidebarSectionsNavProps) {
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((section) => (
            <SidebarMenuItem key={section.key}>
              <SidebarMenuButton isActive={activeSection === section.key} onClick={() => onSelectSection(section.key)}>
                <section.icon />
                <span>{section.label}</span>
              </SidebarMenuButton>
              {section.badge !== undefined && section.badge > 0 && <SidebarMenuBadge>{section.badge}</SidebarMenuBadge>}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
