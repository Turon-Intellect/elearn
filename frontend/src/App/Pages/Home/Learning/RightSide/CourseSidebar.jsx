import React from "react";
import SidebarSection from "./SidebarSection";

const CourseSidebar = ({
  data,
  selectedVideo,
  setSelectedVideo,
  openSection,
  setOpenSection,
  onSectionChange,
}) => {
  return (
    <aside className="sticky top-24 rounded-[1.75rem] border border-[#e5e7eb] bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)] md:p-5">
      <div className="mb-5 flex items-center justify-between gap-3 px-1">
        <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
          Kurs tarkibi
        </h4>
        <div className="rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-[9px] font-semibold text-sky-700 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-300">
          {data?.length} bo'lim
        </div>
      </div>

      <div className="custom-scrollbar max-h-[calc(100vh-12rem)] space-y-3 overflow-y-auto pr-1">
        {data?.map((section, index) => (
          <SidebarSection
            key={section.id}
            section={section}
            index={index}
            isOpen={openSection === section.id}
            selectedVideo={selectedVideo}
            setSelectedVideo={setSelectedVideo}
            onToggle={() => {
              setOpenSection(openSection === section.id ? null : section.id);
              if (onSectionChange) onSectionChange(section.id);
            }}
          />
        ))}
      </div>
    </aside>
  );
};

export default CourseSidebar;


