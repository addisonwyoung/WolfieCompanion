import { useEffect, useState } from 'react'
export default function ProfileSkeleton() {
  const [visible,setVisible]=useState(false)
  useEffect(()=>{const timer=setTimeout(()=>setVisible(true),175);return()=>clearTimeout(timer)},[])
  if(!visible)return <div className="profile-loading-space" aria-busy="true" aria-label="Loading student profile"/>
  return <div className="profile-skeleton" role="status" aria-label="Loading student profile"><span className="sr-only">Loading profile</span><div aria-hidden="true"><div className="profile-skeleton-avatar"/><div className="profile-skeleton-line"/><div className="profile-skeleton-line"/><div className="profile-skeleton-line"/></div></div>
}
