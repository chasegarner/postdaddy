import { cn } from "@/lib/utils";
import type { IconType } from "@react-icons/all-files";
import type React from "react";

interface Props {
  readonly title: string;
  readonly children: React.ReactNode;
  readonly icon: IconType;
  readonly className?: string;
}

export function PromotionBanner(props: Props) {
  const { title, icon, children, className } = props;

  return (
    <div
      className={cn(
        "flex flex-row justify-between gap-3 rounded-xl bg-slate-800 px-4 py-4 text-white sm:flex-col md:gap-2 md:px-3 md:py-2.5",
        className,
      )}
    >
      <div className="flex flex-col items-start gap-4 md:flex-row md:items-center">
        <div className="hidden h-12 w-12 items-center justify-center rounded-md bg-slate-700 lg:flex">
          {icon({
            className: "w-6 h-6",
          })}
        </div>
        <div className="flex flex-col gap-0.5 pe-4 sm:pe-0">
          <p className="font-medium">{title}</p>
          <p className="text-sm text-gray-300">{children}</p>
        </div>
      </div>
    </div>
  );
}
