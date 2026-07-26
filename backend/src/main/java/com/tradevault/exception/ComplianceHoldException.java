package com.tradevault.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.FORBIDDEN)
public class ComplianceHoldException extends RuntimeException {
    public ComplianceHoldException(String message) {
        super(message);
    }

    public ComplianceHoldException(String message, Throwable cause) {
        super(message, cause);
    }
}
