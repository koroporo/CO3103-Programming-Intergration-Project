import FileViewer from "@file-viewer/react";
import "./SlideLayout.css";

const viewerOptions = {
  locale: "en-US",
  toolbar: {
    download: true,
    print: false,
    exportHtml: false,
    zoom: true,
    position: "top",
    order: ["download", "zoom"],
  },
};

export default function SlideLayout({ slide, title }) {
  if (!slide) {
    return (
      <div className="slide-layout">
        <p>No slides available for this lesson.</p>
      </div>
    );
  }

  return (
    <div className="slide-layout">
      <FileViewer
        key={`${slide}:${title || ""}`}
        className="slide-layout__viewer"
        url={slide}
        name={title || "Lesson material"}
        options={viewerOptions}
      />
    </div>
  );
}