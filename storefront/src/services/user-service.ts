import type { User } from '@dclub/types';
import { authService } from './auth-service';

export interface UserService {
  getCurrentUser(): Promise<User | null>;
}

export const userService: UserService = {
  async getCurrentUser() {
    return await authService.getCurrentUser();
  },
};

