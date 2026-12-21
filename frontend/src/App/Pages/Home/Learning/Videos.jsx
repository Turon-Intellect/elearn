import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { selectInitialLesson } from "../../../../utils/videoPlayback.js";

import { useGetVideos } from "../../../../Hooks/useGetVideos";
import { VideosSkeleton } from "../../../Companents/Skeleton/Skeleton.jsx";
import {
  CertificateDesign,
  getStoredStudentName,
} from "../Certificate/certificateShared.jsx";
import VideoCertificatePrompt from "./VideoCertificatePrompt.jsx";
import Coments from "./VideoComps/Coments";
import HeaderOfVideo from "./VideoComps/HeaderOfVideo";
import VideoPlayer from "./VideoComps/VideoPlayer";
import VideoAverageRating from "./VideoComps/VideoAverageRating";
import VideoRatingInput from "./VideoComps/VideoRatingInput";
import CourseSidebar from "./RightSide/CourseSidebar";
import useCourseCertificateFlow from "./useCourseCertificateFlow.js";
import VideoUpload from "./VideoUpload.jsx";
import LessonResources from "./LessonResources.jsx";
import { toast } from "sonner";

const globalScrollbarStyles = {
  __html:
    ".custom-scrollbar::-webkit-scrollbar { width: 8px; } .custom-scrollbar::-webkit-scrollbar-track { background: transparent; } .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.65); border: 2px solid transparent; background-clip: padding-box; border-radius: 9999px; } .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(14, 165, 233, 0.78); border: 2px solid transparent; background-clip: padding-box; } .custom-scrollbar { scrollbar-width: thin; scrollbar-color: rgba(148, 163, 184, 0.72) transparent; } .dark .custom-scrollbar { scrollbar-color: rgba(56, 189, 248, 0.62) transparent; }",
};

function VideoLessonOverview({ selectedVideo }) {
  return (
    <div className="relative overflow-hidden rounded-[1rem] border border-[#e5e7eb] bg-white px-4 py-3.5 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_14px_32px_rgba(2,6,23,0.22)] md:px-5 md:py-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex items-center gap-2">
            <span className="block h-3.5 w-1 rounded-full bg-cyan-400" />
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
              Dars haqida
            </h3>
          </div>
          <p className="line-clamp-2 text-sm font-medium leading-5 text-slate-700 dark:text-slate-300">
            {selectedVideo?.small_description || "Dars tavsifi hozircha kiritilmagan."}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-t border-slate-100 pt-3 dark:border-slate-800 sm:gap-x-5 lg:flex-nowrap lg:justify-end lg:border-l lg:border-t-0 lg:py-0 lg:pl-5 lg:pt-0">
          <VideoRatingInput selectedVideo={selectedVideo} />
          <div className="hidden h-8 w-px bg-slate-200 dark:bg-slate-800 sm:block" />
          <VideoAverageRating selectedVideo={selectedVideo} />
        </div>
      </div>
    </div>
  );
}

function Videos() {
  const { idCourse } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useGetVideos(idCourse);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedVideoId = searchParams.get("video");

  const [selectedVideo, setSelectedVideo] = useState(null);
  const [openSection, setOpenSection] = useState(null);
  const selectVideo = video => {
    if (video.is_accessible === false) { toast.warning("Avval oldingi videoni oxirigacha ko‘rib chiqing."); return; }
    setSelectedVideo(video);
    setOpenSection(video.section);
    setSearchParams(previous => { previous.set("video", String(video.id)); return previous; }, { replace: true });
  };

  const fallbackStudentName = useMemo(() => getStoredStudentName(), []);
  const {
    certificateAction,
    certificateRenderRef,
    handleCertificateAction,
    isCertificateProcessing,
    isCertificatePromptOpen,
    renderableCertificate,
    setIsCertificatePromptOpen,
  } = useCourseCertificateFlow(idCourse);

  useEffect(() => {
    if (typeof data === "string") {
      navigate("/");
    }
  }, [data, navigate]);

  useEffect(() => {
    if (!Array.isArray(data) || data.length === 0) return;

    const initial = selectInitialLesson(data, requestedVideoId);
    if (!initial) return;
    const firstSectionWithVideo = initial.section;
    const firstVideo = initial.video;

    if (!selectedVideo || (requestedVideoId && String(firstVideo.id) === requestedVideoId && String(selectedVideo.id) !== requestedVideoId)) {
      setSelectedVideo(firstVideo);
      setOpenSection(firstSectionWithVideo.id);
      return;
    }

    let matchedVideo = null;
    let matchedSectionId = null;

    for (const section of data) {
      const video = section.videos.find((item) => item.id === selectedVideo.id);
      if (video) {
        matchedVideo = video;
        matchedSectionId = section.id;
        break;
      }
    }

    if (!matchedVideo) {
      setSelectedVideo(firstVideo);
      setOpenSection(firstSectionWithVideo.id);
      return;
    }

    if (openSection == null && matchedSectionId) {
      setOpenSection(matchedSectionId);
    }

    const prevProgress = selectedVideo.user_progress || {};
    const nextProgress = matchedVideo.user_progress || {};

    const progressChanged =
      prevProgress.is_completed !== nextProgress.is_completed ||
      prevProgress.completed_at !== nextProgress.completed_at;

    const metaChanged =
      selectedVideo.title !== matchedVideo.title ||
      selectedVideo.small_description !== matchedVideo.small_description ||
      selectedVideo.video_file !== matchedVideo.video_file ||
      JSON.stringify(selectedVideo.resources || []) !== JSON.stringify(matchedVideo.resources || []) ||
      selectedVideo.is_accessible !== matchedVideo.is_accessible ||
      selectedVideo.views_count !== matchedVideo.views_count ||
      selectedVideo.average_rating !== matchedVideo.average_rating ||
      selectedVideo.user_rating !== matchedVideo.user_rating;

    if (progressChanged || metaChanged) {
      setSelectedVideo(matchedVideo);
    }
  }, [data, openSection, requestedVideoId, selectedVideo]);

  if (isLoading) return <VideosSkeleton />;
  if (isError) return <main className="app-shell app-shell-gutter py-8"><div role="alert" className="space-y-4 rounded-2xl border border-red-200 bg-white p-6 dark:bg-slate-900"><p className="text-red-600">Darslar yuklanmadi: {error?.response?.data?.detail || error?.message}</p><button onClick={() => void refetch()} className="rounded-lg bg-blue-600 px-4 py-2 text-white">Qayta urinish</button><Link to="/intellect/library" className="ml-4 text-blue-600">Mavjud video va testlar</Link></div></main>;

  return (
    <>
      {renderableCertificate ? (
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: -10000,
            top: -10000,
            pointerEvents: "none",
            userSelect: "none",
          }}
        >
          <CertificateDesign
            cert={renderableCertificate}
            fallbackStudentName={fallbackStudentName}
            ref={certificateRenderRef}
          />
        </div>
      ) : null}

      {isCertificatePromptOpen ? (
        <VideoCertificatePrompt
          isCertificateProcessing={isCertificateProcessing}
          onClose={() => setIsCertificatePromptOpen(false)}
          onConfirm={() => {
            setIsCertificatePromptOpen(false);
            void handleCertificateAction();
          }}
        />
      ) : null}

      <div className="min-h-screen bg-transparent text-slate-900 transition-colors duration-500 dark:text-slate-100">
        <main className="mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-8">
          <div className="flex flex-wrap items-center justify-between gap-3"><Link to="/intellect/library" className="rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 dark:bg-slate-900">Mavjud video va testlar</Link><VideoUpload sections={data} onUploaded={(video) => {
            selectVideo(video);
            void refetch();
          }} /></div>
          <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="order-2 space-y-4 xl:order-1 xl:col-span-8">
              <div className="overflow-hidden rounded-[1.25rem] border border-[#e5e7eb] bg-black shadow-sm dark:border-slate-800 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
                <HeaderOfVideo
                  selectedVideo={selectedVideo}
                  certificateAction={certificateAction}
                  compact
                />

                <VideoPlayer
                  key={selectedVideo?.id || "empty"}
                  selectedVideo={selectedVideo}
                  idCourse={idCourse}
                  refetch={refetch}
                  attached
                />
              </div>

              <VideoLessonOverview selectedVideo={selectedVideo} />
              {selectedVideo ? <LessonResources key={selectedVideo.id} video={selectedVideo} onChanged={refetch} /> : null}

              {selectedVideo ? <Coments vidId={selectedVideo.id} /> : null}
            </div>

            <div className="order-1 xl:order-2 xl:col-span-4">
              <CourseSidebar
                data={data}
                selectedVideo={selectedVideo}
                setSelectedVideo={selectVideo}
                openSection={openSection}
                setOpenSection={setOpenSection}
                onSectionChange={(id) => navigate(id)}
              />
            </div>
          </div>
        </main>

        <style dangerouslySetInnerHTML={globalScrollbarStyles} />
      </div>
    </>
  );
}

export default Videos;
