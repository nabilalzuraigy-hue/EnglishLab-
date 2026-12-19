import React from "react";

const BIDI_TOKEN_RE =
  /(\([A-Za-z0-9\s\-–+&/.,]+\)|[A-C][12]\s*[-–]\s*[A-C][12]|[A-Za-z][A-Za-z0-9\-–+&/'’.:]*[A-Za-z0-9]|[A-Za-z])/g;

export const BidiText: React.FC<{ text: string; className?: string }> = ({
  text,
  className = "",
}) => {
  if (!text) return null;
  const parts = text.split(BIDI_TOKEN_RE);
  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (idx % 2 === 1) {
          return (
            <bdi
              key={idx}
              dir="ltr"
              className="inline-block whitespace-nowrap font-en"
            >
              {part}
            </bdi>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
};
