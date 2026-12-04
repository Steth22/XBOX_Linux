#!/usr/bin/python3
"""Verify the built image's real greetd PAM stack with the disposable build account."""
import ctypes as c
import os


class Message(c.Structure):
    _fields_ = [('style', c.c_int), ('text', c.c_char_p)]


class Response(c.Structure):
    _fields_ = [('text', c.c_void_p), ('code', c.c_int)]


Conversation = c.CFUNCTYPE(c.c_int, c.c_int, c.POINTER(c.POINTER(Message)),
                          c.POINTER(c.POINTER(Response)), c.c_void_p)


class PamConversation(c.Structure):
    _fields_ = [('callback', Conversation), ('data', c.c_void_p)]


libc = c.CDLL('libc.so.6')
libc.calloc.argtypes, libc.calloc.restype = [c.c_size_t, c.c_size_t], c.c_void_p
libc.strdup.argtypes, libc.strdup.restype = [c.c_char_p], c.c_void_p
libc.free.argtypes = [c.c_void_p]
password = os.environ['URAX_PAM_TEST_PASSWORD'].encode()


@Conversation
def answer(count, messages, result, _):
    allocated = libc.calloc(count, c.sizeof(Response))
    if not allocated:
        return 5
    responses = c.cast(allocated, c.POINTER(Response))
    for index in range(count):
        if messages[index].contents.style in (1, 2):
            responses[index].text = libc.strdup(password)
            if not responses[index].text:
                for previous in range(index):
                    libc.free(responses[previous].text)
                libc.free(allocated)
                return 5
    result[0] = responses
    return 0


pam = c.CDLL('libpam.so.0')
pam.pam_start.argtypes = [c.c_char_p, c.c_char_p, c.POINTER(PamConversation), c.POINTER(c.c_void_p)]
pam.pam_authenticate.argtypes = pam.pam_acct_mgmt.argtypes = pam.pam_end.argtypes = [c.c_void_p, c.c_int]
pam.pam_strerror.argtypes, pam.pam_strerror.restype = [c.c_void_p, c.c_int], c.c_char_p
handle = c.c_void_p()
conversation = PamConversation(answer)
code = pam.pam_start(b'greetd', b'uraxos-pam-test', c.byref(conversation), c.byref(handle))
if code:
    raise SystemExit(f'Could not start greetd PAM check ({code})')
try:
    for action in (pam.pam_authenticate, pam.pam_acct_mgmt):
        code = action(handle, 0)
        if code:
            raise SystemExit(f'{action.__name__}: {pam.pam_strerror(handle, code).decode()}')
finally:
    pam.pam_end(handle, code)
print('greetd accepted the disposable account password')
