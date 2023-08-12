import { FaExclamationTriangle } from "@react-icons/all-files/fa/FaExclamationTriangle";

interface Props {
  readonly children: React.ReactNode;
}

export function Alert(props: Props) {
  const { children } = props;
  return (
    <div className="border-l-4 border-yellow-400 bg-yellow-50 p-4">
      <div className="flex">
        <div className="shrink-0">
          <FaExclamationTriangle
            aria-hidden="true"
            className="h-5 w-5 text-yellow-400"
          />
        </div>
        <div className="ml-3">
          <p className="text-sm text-yellow-700">{children}</p>
        </div>
      </div>
    </div>
  );
}
