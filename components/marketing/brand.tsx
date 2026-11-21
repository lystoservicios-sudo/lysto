import Image from 'next/image'

export function Brand() {
  return <Image
    className="m-brand"
    src="/images/brand/lysto-logo.svg"
    alt=""
    width={1360}
    height={310}
    loading="eager"
    unoptimized
  />
}
