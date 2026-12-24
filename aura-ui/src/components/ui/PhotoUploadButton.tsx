import AddPhotoAlternateOutlined from "@mui/icons-material/AddPhotoAlternateOutlined";
import { Button } from "@gemsforge/ui";
import { useRef, type ChangeEvent, type ReactNode } from "react";

/**
 * Library button that opens the browser's photo chooser. The file input is hidden from the page and from
 * assistive technology, because the button carries the accessible name in `label`.
 */
export function PhotoUploadButton({ label, multiple = false, disabled = false, onChange, children }: {
  label: string; multiple?: boolean; disabled?: boolean; onChange: (event: ChangeEvent<HTMLInputElement>) => void; children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return <>
    <Button variant="outline" disabled={disabled} label={label} startIcon={<AddPhotoAlternateOutlined />} onClick={() => input.current?.click()}>{children}</Button>
    <input ref={input} type="file" accept="image/*,.heic,.heif" multiple={multiple} hidden disabled={disabled} onChange={onChange} />
  </>;
}
