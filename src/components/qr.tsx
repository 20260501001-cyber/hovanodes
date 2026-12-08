import QR from "qrcode";

export default async function QRCode({ value }: { value: string }) {
  const svg = await QR.toString(value, { type: "svg", margin: 1, width: 180, color: { dark: "#000000", light: "#ffffff" } });
  return <div className="w-[180px] overflow-hidden rounded-lg" dangerouslySetInnerHTML={{ __html: svg }} />;
}
