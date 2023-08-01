import { cn } from "@/lib/utils";
import type { IconType } from "@react-icons/all-files";
import type React from "react";

interface Props {
  title: string;
  children: React.ReactNode;
  icon: IconType;
  className?: string;
}

export const PromotionBanner = (props: Props) => {
  const { title, icon, children, className } = props;

  return (
    <div
      className={cn(
        "mt-8 flex flex-row justify-between gap-3 rounded-xl bg-blue-700 px-4 py-4 pb-0.5 text-gray-200 sm:flex-col md:gap-2 md:px-3 md:py-2.5",
        className,
      )}
    >
      <div className="flex flex-col items-start gap-4 md:flex-row md:items-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-md">
          {icon({
            className: "w-6 h-6",
          })}
        </div>
        <div className="flex flex-col gap-0.5 pe-4 sm:pe-0">
          <p className="font-medium">{title}</p>
          <p>{children}</p>
        </div>
      </div>
    </div>
  );
};
