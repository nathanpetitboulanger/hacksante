import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API, seg, toParams } from './http';
import {
  ForumQuery,
  LikeResultDto,
  PostCreateDto,
  PostDto,
  PostSummaryDto,
  ReplyCreateDto,
  ReplyDto,
} from './models';

/** Entraide: the forum. */
@Injectable({ providedIn: 'root' })
export class ForumApi {
  private readonly http = inject(HttpClient);

  /** GET /forum/posts?topic=&sort=top|recent|foryou&childId=&q= */
  posts(query?: ForumQuery): Observable<PostSummaryDto[]> {
    return this.http.get<PostSummaryDto[]>(`${API}/forum/posts`, { params: toParams(query) });
  }

  /** GET /forum/posts/{id} */
  post(postId: number): Observable<PostDto> {
    return this.http.get<PostDto>(`${API}/forum/posts/${seg(postId)}`);
  }

  /** POST /forum/posts */
  createPost(post: PostCreateDto): Observable<PostDto> {
    return this.http.post<PostDto>(`${API}/forum/posts`, post);
  }

  /** POST /forum/posts/{id}/replies */
  reply(postId: number, reply: ReplyCreateDto): Observable<ReplyDto> {
    return this.http.post<ReplyDto>(`${API}/forum/posts/${seg(postId)}/replies`, reply);
  }

  /** POST /forum/posts/{id}/like (toggle) */
  likePost(postId: number): Observable<LikeResultDto> {
    return this.http.post<LikeResultDto>(`${API}/forum/posts/${seg(postId)}/like`, {});
  }

  /** POST /forum/replies/{id}/like (toggle) */
  likeReply(replyId: number): Observable<LikeResultDto> {
    return this.http.post<LikeResultDto>(`${API}/forum/replies/${seg(replyId)}/like`, {});
  }
}
