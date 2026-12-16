import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("")

export function UserAvatar({
  name,
  image,
  size = "default",
}: {
  name: string
  image: string | null
  size?: "default" | "sm" | "lg"
}) {
  return (
    <Avatar size={size}>
      {/* Google refuses to serve profile pictures to some referring sites. */}
      {image !== null && <AvatarImage src={image} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  )
}
