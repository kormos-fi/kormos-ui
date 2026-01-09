/**
 * Утилиты для декодирования и логирования ошибок Solana/Anchor
 */

import { ProgramError } from '@coral-xyz/anchor';

export interface DecodedError {
  type: 'anchor' | 'solana' | 'network' | 'unknown';
  code?: number;
  message: string;
  logs?: string[];
  instructionError?: unknown;
}

/**
 * Декодировать ошибку Anchor программы
 */
export function decodeAnchorError(error: unknown, _programId?: string): DecodedError {
  // Anchor ProgramError
  if (error instanceof ProgramError) {
    return {
      type: 'anchor',
      code: error.code,
      message: error.msg || `Anchor Error ${error.code}`,
      logs: error.logs,
    };
  }

  // Попытка извлечь Anchor ошибку из объекта
  if (error.code && error.msg) {
    return {
      type: 'anchor',
      code: error.code,
      message: error.msg,
      logs: error.logs,
    };
  }

  // Попытка найти Anchor ошибку в логах
  if (error.logs && Array.isArray(error.logs)) {
    const anchorErrorLog = error.logs.find((log: string) => 
      log.includes('Program log: AnchorError') || 
      log.includes('AnchorError') ||
      log.includes('Error:')
    );
    
    if (anchorErrorLog) {
      // Попытка извлечь код ошибки из лога
      const msgMatch = anchorErrorLog.match(/Error Message: (.+)/);
      
      return {
        type: 'anchor',
        message: msgMatch ? msgMatch[1] : anchorErrorLog,
        logs: error.logs,
      };
    }
  }

  // Solana ошибки
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    // Instruction error
    if (error.message.includes('InstructionError')) {
      return {
        type: 'solana',
        message: error.message,
        instructionError: 'instructionError' in error ? error.instructionError : undefined,
        logs: 'logs' in error && Array.isArray(error.logs) ? error.logs : undefined,
      };
    }

    // Insufficient funds
    if (error.message.includes('insufficient funds') || error.message.includes('0x1')) {
      return {
        type: 'solana',
        message: 'Недостаточно средств для выполнения транзакции',
        logs: 'logs' in error && Array.isArray(error.logs) ? error.logs : undefined,
      };
    }

    // Account not found
    if (error.message.includes('AccountNotFound') || error.message.includes('0x0')) {
      return {
        type: 'solana',
        message: 'Аккаунт не найден',
        logs: 'logs' in error && Array.isArray(error.logs) ? error.logs : undefined,
      };
    }
  }

  // Network errors
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' && 
      (error.message.includes('fetch') || error.message.includes('network'))) {
    return {
      type: 'network',
      message: 'Ошибка сети. Проверьте подключение к интернету и RPC endpoint.',
      logs: 'logs' in error && Array.isArray(error.logs) ? error.logs : undefined,
    };
  }

  // Unknown error
  let errorMessage: string;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    errorMessage = error.message;
  } else if (error instanceof Error) {
    errorMessage = error.message;
  } else {
    // Handle non-Error objects - convert to string safely
    if (error && typeof error === 'object') {
      try {
        errorMessage = JSON.stringify(error);
      } catch {
        errorMessage = 'Неизвестная ошибка (объект)';
      }
    } else if (error === null || error === undefined) {
      errorMessage = 'Неизвестная ошибка';
    } else if (typeof error === 'string' || typeof error === 'number' || typeof error === 'boolean') {
      // For primitives, safe to convert to string
      errorMessage = String(error);
    } else {
      // Fallback for any other type
      errorMessage = 'Неизвестная ошибка';
    }
  }
  
  return {
    type: 'unknown',
    message: errorMessage,
    logs: error && typeof error === 'object' && 'logs' in error && Array.isArray(error.logs) ? error.logs : undefined,
  };
}

/**
 * Форматировать ошибку для отображения пользователю
 */
export function formatErrorForUser(error: unknown, programId?: string): string {
  const decoded = decodeAnchorError(error, programId);
  
  // Показываем понятное сообщение пользователю
  if (decoded.type === 'anchor' && decoded.message) {
    return decoded.message;
  }
  
  if (decoded.type === 'solana') {
    return decoded.message;
  }
  
  if (decoded.type === 'network') {
    return decoded.message;
  }
  
  // Для неизвестных ошибок показываем общее сообщение
  return 'Произошла ошибка при выполнении транзакции. Попробуйте еще раз.';
}

/**
 * Логировать ошибку с детальной информацией
 */
export function logError(error: unknown, context: string, programId?: string) {
  const decoded = decodeAnchorError(error, programId);
  
  console.group(`❌ Error in ${context}`);
  console.error('Type:', decoded.type);
  console.error('Message:', decoded.message);
  if (decoded.code) {
    console.error('Code:', decoded.code);
  }
  if (decoded.logs && decoded.logs.length > 0) {
    console.group('Logs:');
    decoded.logs.forEach((log, idx) => {
      console.log(`[${idx}]`, log);
    });
    console.groupEnd();
  }
  if (decoded.instructionError) {
    console.error('Instruction Error:', decoded.instructionError);
  }
  console.error('Original error:', error);
  console.groupEnd();
  
  return decoded;
}

