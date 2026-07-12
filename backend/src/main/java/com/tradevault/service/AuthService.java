package com.tradevault.service;

import com.tradevault.dto.*;
import org.springframework.security.core.Authentication;

public interface AuthService {
    AuthResponse authenticateUser(LoginRequest loginRequest);
    void registerUser(RegisterRequest registerRequest);
    AuthResponse getCurrentUser(Authentication authentication);
    AuthResponse updateProfile(Authentication authentication, UpdateProfileRequest request);
}
