package com.tradevault.exception;

import com.tradevault.dto.ApiResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import static org.junit.jupiter.api.Assertions.*;

public class GlobalExceptionHandlerTest {

    private GlobalExceptionHandler exceptionHandler;

    @BeforeEach
    void setUp() {
        exceptionHandler = new GlobalExceptionHandler();
    }

    @Test
    void handleComplianceHold_returnsForbidden() {
        ComplianceHoldException ex = new ComplianceHoldException("COMPLIANCE_HOLD: Entity is flagged");
        ResponseEntity<ApiResponse<Void>> response = exceptionHandler.handleComplianceHold(ex);

        assertEquals(HttpStatus.FORBIDDEN, response.getStatusCode());
        assertNotNull(response.getBody());
        assertFalse(response.getBody().isSuccess());
        assertEquals("COMPLIANCE_HOLD: Entity is flagged", response.getBody().getMessage());
    }

    @Test
    void handleDuplicateResource_returnsConflict() {
        DuplicateResourceException ex = new DuplicateResourceException("Username is already taken!");
        ResponseEntity<ApiResponse<Void>> response = exceptionHandler.handleDuplicateResource(ex);

        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
        assertNotNull(response.getBody());
        assertFalse(response.getBody().isSuccess());
        assertEquals("Username is already taken!", response.getBody().getMessage());
    }

    @Test
    void handleInvalidStatusTransition_returnsBadRequest() {
        InvalidStatusTransitionException ex = new InvalidStatusTransitionException("Invalid Letter of Credit status transition: DRAFT -> ACTIVE");
        ResponseEntity<ApiResponse<Void>> response = exceptionHandler.handleInvalidStatusTransition(ex);

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        assertNotNull(response.getBody());
        assertFalse(response.getBody().isSuccess());
        assertEquals("Invalid Letter of Credit status transition: DRAFT -> ACTIVE", response.getBody().getMessage());
    }

    @Test
    void handleUnauthorizedAccess_returnsForbidden() {
        UnauthorizedAccessException ex = new UnauthorizedAccessException("Only Admin or Operations can perform this action");
        ResponseEntity<ApiResponse<Void>> response = exceptionHandler.handleUnauthorizedAccess(ex);

        assertEquals(HttpStatus.FORBIDDEN, response.getStatusCode());
        assertNotNull(response.getBody());
        assertFalse(response.getBody().isSuccess());
        assertEquals("Only Admin or Operations can perform this action", response.getBody().getMessage());
    }

    @Test
    void handleFileStorage_returnsInternalServerError() {
        FileStorageException ex = new FileStorageException("Could not store file");
        ResponseEntity<ApiResponse<Void>> response = exceptionHandler.handleFileStorage(ex);

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, response.getStatusCode());
        assertNotNull(response.getBody());
        assertFalse(response.getBody().isSuccess());
        assertEquals("Could not store file", response.getBody().getMessage());
    }

    @Test
    void handleResourceNotFound_returnsNotFound() {
        ResourceNotFoundException ex = new ResourceNotFoundException("Resource not found");
        ResponseEntity<ApiResponse<Void>> response = exceptionHandler.handleResourceNotFound(ex);

        assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        assertNotNull(response.getBody());
        assertFalse(response.getBody().isSuccess());
        assertEquals("Resource not found", response.getBody().getMessage());
    }

    @Test
    void handleBadRequest_returnsBadRequest() {
        BadRequestException ex = new BadRequestException("Invalid parameter");
        ResponseEntity<ApiResponse<Void>> response = exceptionHandler.handleBadRequest(ex);

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        assertNotNull(response.getBody());
        assertFalse(response.getBody().isSuccess());
        assertEquals("Invalid parameter", response.getBody().getMessage());
    }
}
