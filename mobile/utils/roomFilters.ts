import type { AssignedRoom, RoomStatus } from '../types';
export function filterAssignedRooms(rooms: AssignedRoom[], options: { search: string; floor: string; status: 'all' | RoomStatus }): AssignedRoom[] {
  const search = options.search.trim().toLocaleLowerCase();
  return rooms.filter((room) => room.name.toLocaleLowerCase().includes(search) && (options.floor === 'All floors' || room.floor === options.floor) && (options.status === 'all' || room.status === options.status));
}
