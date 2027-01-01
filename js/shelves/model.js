import { id, str, stamps } from '../books/model.js';

export const cleanShelf = r => ({ id: id(r.id), name: str(r.name, 'name', 100, true), description: str(r.description, 'description', 500), ...stamps(r) });
