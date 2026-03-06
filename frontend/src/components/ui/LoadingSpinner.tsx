import React from "react";
import clsx from "clsx";

interface Props {
  fullScreen?: boolean;
  size?: "sm" | "md" | "lg";
}

export default function LoadingSpinner({ fullScreen = false, size = "md" }: Props) {
  const sizeClass = { sm: "h-4 w-4", md: "h-8 w-8", lg: "h-12 w-12" }[size];

  const spinner = (
    <div
      className={clsx(
        "border-4 border-gray-600 border-t-indigo-500 rounded-full animate-spin",
        sizeClass
      )}
    />
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-gray-950">
        {spinner}
      </div>
    );
  }

  return <div className="flex items-center justify-center p-8">{spinner}</div>;
}
